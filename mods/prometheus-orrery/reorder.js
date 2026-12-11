// Dragging spaces to reorder them, for a spaces list grouped by machine with worktree rows under
// their checkout. The same file in bladerunner-spaces, romulus-spaces, bridge-spaces and
// prometheus-orrery (change every copy).
//
// Press a row and move it: it lifts out (the list's own row, drawn as a ghost) and follows the
// pointer, the rows around it slide aside, and a slot shows where it lands. A checkout carries its
// worktree rows with it and moves among its machine's checkouts; a worktree moves among its
// siblings. Near the list's top or bottom edge the list scrolls. A press that doesn't move selects.
//
// The view gives `span(r)`, a row's height plus its bottom margin in script px, and `ghostRow(r)`,
// the row drawn lifted. It draws a row that `dragged(id)` as an empty slot. It calls `arrange(rows)` on its rows,
// `measure(list, rowOf)` after building the list's children, `press(r, e, cx)` on a row's left
// press, `move` and `release` from the list's window mouse handlers, and while drawing a row reads
// `shift(id)` (null when nothing is dragged), `dragged(id)` and `number(id)`. `ghost(insets)` is the
// list's last child.
import { v_flex } from "gpui-base";
import { spaces, run, settings } from "herdr";

const SLOP = 4; // how far a press moves before it is a drag rather than a click
const EDGE = 28; // this close to the list's top or bottom edge, a drag scrolls it
const SCROLL_EVERY = 140;
const OTHER_H = 28; // machine headers, "loading" and "new space" rows
export const SLIDE = { duration: 160, easing: "ease-out" };
// Event positions are window px; dividing by the zoom gives the px the script writes.
const zoom = () => Number(settings()?.zoom) || 1;

export class Reorder {
  constructor(view, scroll) {
    this.view = view;
    this.scroll = scroll;
    this.plan = []; // the list's children: { top, h, r? } in content px
    this.drag = null;
    this.pending = null; // after a drop: the order to show until Herdr's shows it
    this.task = null;
  }

  // After a drop, the rows in the new order until spaces() catches up.
  arrange(rows) {
    const p = this.pending;
    if (!p) return rows;
    if (spaces().map((s) => s.id).join() === p.ids.join()) { this.pending = null; return rows; }
    const at = (r) => { const k = p.ids.indexOf(r.w.id); return k === -1 ? Infinity : k; };
    return [...rows].sort((a, b) => at(a) - at(b));
  }

  // Where each of the list's children sits; `rowOf` maps a row's element to its row.
  measure(list, rowOf) {
    let top = 0;
    this.plan = list.map((el) => {
      const r = rowOf.get(el);
      const h = r ? this.view.span(r) : OTHER_H;
      const entry = { top, h, r };
      top += h;
      return entry;
    });
  }

  // The units the pressed row moves among, each { ids, rows, top, h }, and which one it is.
  units(id) {
    const at = this.plan.findIndex((p) => p.r?.w.id === id);
    if (at === -1) return null;
    const tree = Boolean(this.plan[at].r.tree);
    // The run of rows around it: a machine's rows, or one checkout's worktrees.
    const fits = (p) => p.r && (!tree || p.r.tree);
    let a = at, b = at;
    while (a > 0 && fits(this.plan[a - 1])) a--;
    while (b < this.plan.length - 1 && fits(this.plan[b + 1])) b++;
    const out = [];
    for (let k = a; k <= b; k++) {
      const p = this.plan[k];
      if (tree || !p.r.tree || out.length === 0) out.push({ ids: [], rows: [], top: p.top, h: 0 });
      const u = out[out.length - 1];
      u.ids.push(p.r.w.id); u.rows.push(p.r); u.h += p.h;
    }
    const from = out.findIndex((u) => u.ids[0] === id);
    return from === -1 ? null : { units: out, from };
  }

  press(r, e, cx) {
    cx.stop_propagation();
    const grab = (e.local_position?.y ?? 0) / zoom();
    const top = this.plan.find((p) => p.r?.w.id === r.w.id)?.top ?? 0;
    // y0: the pointer in the list's box (script px) at the press: the row's top in the content,
    // less the scroll, plus where on the row it was picked up.
    this.drag = { id: r.w.id, grab, startY: e.position.y, y0: top - this.scroll.offset().y + grab, live: false, localY: 0 };
  }

  move(e, cx) {
    const d = this.drag;
    if (!d) return;
    // Released outside the window, where no release reaches us.
    if (e.pressed_button !== "left") return this.cancel(cx);
    // Where the pointer is in the list's box, from where it was pressed plus how far it has moved
    // (window px over the zoom). Not the list's own local_position: since Herdr 0.1.18 that
    // already counts the scroll, so a drag in a scrolled list (the bottom spaces) went astray.
    d.localY = d.y0 + (e.position.y - d.startY) / zoom();
    if (!d.live) {
      if (Math.abs(e.position.y - d.startY) / zoom() < SLOP) return undefined;
      const found = this.units(d.id);
      // Nothing to move past (a lone space, an only worktree): it stays a click.
      if (!found || found.units.length < 2) return undefined;
      Object.assign(d, found, { live: true });
      this.task = cx.timer.every(SCROLL_EVERY, (later) => this.edgeScroll(later));
    }
    this.follow(d);
    cx.notify();
    return undefined;
  }

  // The ghost's top (kept within its run of rows) and where it would land.
  follow(d) {
    const me = d.units[d.from];
    const first = d.units[0], last = d.units[d.units.length - 1];
    const lo = first.top, hi = last.top + last.h - me.h;
    d.ghostTop = Math.min(Math.max(d.localY + this.scroll.offset().y - d.grab, lo), hi);
    // It passes a unit above once its top edge is above that unit's middle, and one below once its
    // bottom edge is below that unit's middle: the same distance either way, whatever the heights.
    let to = 0;
    d.units.forEach((u, k) => {
      const middle = u.top + u.h / 2;
      if (k < d.from ? d.ghostTop >= middle : k > d.from && d.ghostTop + me.h > middle) to++;
    });
    d.to = to;
  }

  // The units in the order they'd have if dropped now.
  landed(d) {
    const rest = d.units.filter((_, k) => k !== d.from);
    rest.splice(d.to, 0, d.units[d.from]);
    return rest;
  }

  release(cx) {
    const d = this.drag;
    if (!d) return;
    this.stop();
    this.drag = null;
    if (!d.live) { run("space.select", { id: d.id }); return cx.notify(); }
    if (d.to !== d.from) {
      // The whole order with the moved run's ids in their new places, then the moves that make it.
      const run_ = d.units.flatMap((u) => u.ids);
      const now = this.landed(d).flatMap((u) => u.ids);
      const order = spaces().map((s) => s.id);
      const start = Math.min(...run_.map((id) => order.indexOf(id)));
      const target = [...order.filter((id) => !run_.includes(id))];
      target.splice(start, 0, ...now);
      const live = [...order];
      for (let i = 0; i < target.length; i++) {
        const from = live.indexOf(target[i]);
        if (from === i || from === -1) continue;
        run("space.move", { id: target[i], index: i + 1 });
        live.splice(i, 0, live.splice(from, 1)[0]);
      }
      const pending = { ids: target };
      this.pending = pending;
      cx.timer.after(1500, (later) => { if (this.pending === pending) { this.pending = null; later.notify(); } });
    }
    return cx.notify();
  }

  cancel(cx) {
    this.stop();
    this.drag = null;
    cx.notify();
  }

  stop() {
    this.task?.cancel();
    this.task = null;
  }

  // Held near the top or bottom edge: bring the next child past that edge into view.
  edgeScroll(cx) {
    const d = this.drag;
    if (!d?.live) return;
    this.follow(d);
    const view = this.scroll.viewport_size().height;
    const offset = this.scroll.offset().y;
    let reveal = -1;
    if (d.localY < EDGE) this.plan.forEach((p, k) => { if (p.top < offset - 1) reveal = k; });
    else if (d.localY > view - EDGE) reveal = this.plan.findIndex((p) => p.top + p.h > offset + view + 1);
    if (reveal >= 0) this.scroll.scroll_to_item(reveal);
    cx.notify();
  }

  live() { return Boolean(this.drag?.live); }

  // How far a row slides while a drag is on (0 outside the moving run); null with no drag.
  shift(id) {
    const d = this.drag;
    if (!d?.live) return null;
    let top = d.units[0].top;
    for (const u of this.landed(d)) {
      const k = u.ids.indexOf(id);
      if (k !== -1) return top - u.top;
      top += u.h;
    }
    return 0;
  }

  dragged(id) { return Boolean(this.drag?.live && this.drag.units[this.drag.from].ids.includes(id)); }

  // A row's number in the order it would have if dropped now (1 = first space).
  number(id) {
    const d = this.drag;
    if (!d?.live) return null;
    const order = spaces().map((s) => s.id);
    const run_ = d.units.flatMap((u) => u.ids);
    const start = Math.min(...run_.map((x) => order.indexOf(x)));
    const k = this.landed(d).flatMap((u) => u.ids).indexOf(id);
    return k === -1 ? order.indexOf(id) + 1 : start + k + 1;
  }

  // The lifted rows, over everything else in the list; `insets` matches the list's side padding.
  ghost({ left = 0, right = 0 } = {}) {
    const d = this.drag;
    if (!d?.live) return null;
    return v_flex().absolute().left(left).right(right).top(d.ghostTop)
      .children(d.units[d.from].rows.map((r) => this.view.ghostRow(r)));
  }
}
