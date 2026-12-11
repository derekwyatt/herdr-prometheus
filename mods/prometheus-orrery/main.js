// Prometheus orrery for the `Prometheus` layout: the spaces as the Engineers' star map, the
// glowing volumetric map David wakes in the Orrery room. A cyan core; dashed orbit rings; each
// space an orb on a ring, drifting a little in place; pollen motes floating up through it.
//            ·  ˚        PROMETHEUS · ORRERY            05
//        ╭ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ╮
//      ╭─ ─ ─ ◉ herdr ─ ─ ─ ─ ─ ╮       the shown space: emerald (Earth, lit on the map), ringed
//     ·  ○        ✺ core          ·      working: cyan, its halo breathing
//      ╰─ ─ ─ ─ ─ ─ ─ ● ─ ─ ─ ─╯       blocked: magenta, pulsing; done: yellow; idle: dim cyan
//   ─────────────────────────────
//   MANIFEST
//   ▌● HERDR                     01 · LOCAL     the same spaces as a list, for reading names
//    ○ NOTES                     03 · VPS
//   + NEW SPACE
// Click an orb or a row: show that space. Right-click: the space menu. Double-click a row:
// rename. Drag a row to reorder the spaces (reorder.js, shared with bladerunner-spaces). Hover an orb: it grows 40%; a blue one turns emerald. The orbs' places come from their
// order (golden-angle spacing over four rings). A new space falls in from outside the map, and its
// pull sets the others sliding round to new orbits, nearest first. A closed one is flung out of the
// map, fading, and the rest ripple into the gap.
// Fonts: Syncopate (Apache 2.0) and Jura (SIL OFL 1.1) in ./fonts load for the whole layout.
// The layout's background is ./art/orrery.png.

import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { spaces, run, openOverlay, shared, window, layoutOptions } from "herdr";
import { Reorder, SLIDE } from "./reorder.js";

const C = { void: "#03050a", deep: "#060b12", line: "#16323d", lineHi: "#2a6276", cyan: "#7fe9ff", cyanDim: "#3c8fa6",
  ice: "#dff9ff", mist: "#8aa3ad", yellow: "#e8d23a", emerald: "#3cf0a0", emeraldDim: "#1d7a52", magenta: "#ff3fb4" };
const TITLE = "Syncopate";
// The wordmark is Syncopate Regular, the thin wide face of the film's title. Asked for by weight, the
// "Syncopate" family draws Bold here (Windows), so fonts/SyncopateWordmark-Regular.ttf is the Regular
// file again under a family name of its own.
const WORDMARK = "Syncopate Wordmark";
const UI = "Jura";
const NBSP = " ";
const RINGS = [0.3, 0.48, 0.66, 0.84];
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
// The arrival's timing (ms). A new orb falls in from outside for ARRIVE; the others start to give
// way SETTLE_AT into that, nearest first, one every RIPPLE, each taking SETTLE to reach its new
// orbit. Several new spaces arrive NEXT apart. TICK is the frame time while it runs (and only then).
const ARRIVE = 1600, LEAVE = 1300, SETTLE_AT = 650, RIPPLE = 120, SETTLE = 1400, NEXT = 300, TICK = 33;
const easeOut = (u) => 1 - (1 - u) ** 3;
const smooth = (u) => u * u * (3 - 2 * u);
const turn = (d) => Math.atan2(Math.sin(d), Math.cos(d)); // the short way round
const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.round(rnd(a, b));
const two = (n) => String(n).padStart(2, "0");
const ahex = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, "0");
const spread = (s) => [...String(s)].map((ch) => (ch === " " ? NBSP + NBSP : ch)).join(NBSP);
const drawn = new Map();
const draw = (key, make) => {
  if (!drawn.has(key)) { if (drawn.size > 400) drawn.clear(); drawn.set(key, make()); }
  return drawn.get(key);
};
const tone = (s) => (s.status === "blocked" ? C.magenta : s.active ? C.emerald : s.status === "working" ? C.cyan
  : s.status === "done" ? C.yellow : C.cyanDim);
const menu = (id) => openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id } } });
// A disc centred on (0, 0) of its parent box: a circle with its centre at the box's middle.
const disc = (d, el) => el.absolute().left(-d / 2).top(-d / 2).w(d).h(d).rounded(d / 2);
// A ring centred in a box of side `box`.
const ring = (box, d, color, dashed = true) => div().absolute().left((box - d) / 2).top((box - d) / 2).w(d).h(d).rounded(d / 2)
  .border(1).border_color(color).when(dashed, (el) => el.border_dashed());

export default class PrometheusOrrery extends View {
  init(_props, cx) {
    this.width = 300;
    this.scroll = ScrollHandle.new();
    this.reorder = new Reorder(this, this.scroll); // dragging MANIFEST rows to reorder spaces
    this.hover = null;
    this.anim = null;
    // Each space's slot on the map (golden-angle spacing over four rings) and the map's rotation.
    this.slots = new Map(spaces().map((s, i) => [s.id, i]));
    // The last look of each space on the map, so a closed one can be drawn leaving.
    this.last = new Map();
    this.rot = 0;
    // A space made or closed rearranges the map. That can come from anywhere (key, menu, CLI), so
    // watch. Until the watch sees a new space, render leaves it off the map.
    cx.timer.every(200, (cx) => {
      const ids = spaces().map((s) => s.id);
      const fresh = ids.filter((id) => !this.slots.has(id));
      const gone = [...this.slots.keys()].filter((id) => !ids.includes(id));
      if ((fresh.length || gone.length) && !this.anim) this.rearrange(ids, fresh, gone, cx);
    });
  }

  // Where a slot sits: radius as a fraction of the map's half-width, and angle.
  static polar(slot, rot) {
    return { r: RINGS[slot % RINGS.length], a: slot * GOLDEN - Math.PI / 2 + rot };
  }

  // The arrival: the new orb comes in from beyond the edge of the map on a curving path, falling
  // onto its orbit. Its pull drags the nearby orbs toward it, and they give way: one after another,
  // nearest first, each slides round to a new place, the whole map turning a little the way the
  // newcomer swung in. A closed space: its orb (a ghost of its last look) is flung out past the
  // edge, tugging its neighbours as it goes, and the rest ripple into new places. Herdr's
  // .transition/.spring don't move anything in this build (they jump to the end), so this ~3 s
  // move is drawn from a short timer that runs only while it plays.
  rearrange(ids, fresh, gone, cx) {
    const P = PrometheusOrrery.polar;
    const from = { slots: new Map(this.slots), rot: this.rot };
    const dir = Math.random() < 0.5 ? 1 : -1;
    const order = ids.map((_, k) => k);
    for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
    this.slots = new Map(ids.map((id, k) => [id, order[k]]));
    this.rot = from.rot + dir * (0.4 + Math.random() * 0.6);
    const arrivals = fresh.map((id, k) => ({ id, start: k * NEXT, dir }));
    // A closed space's orb leaves the way a new one comes: thrown outward on a curve, fading.
    const departures = gone.filter((id) => this.last.has(id))
      .map((id, k) => ({ id, s: this.last.get(id), from: P(from.slots.get(id), from.rot), start: k * NEXT, dir: -dir }));
    // The ripple: nearest the (first) newcomer's landing place first; with none, round the map.
    const xy = ({ r, a }) => [r * Math.cos(a), r * Math.sin(a)];
    const land = fresh.length ? xy(P(this.slots.get(fresh[0]), this.rot)) : null;
    const stay = ids.filter((id) => from.slots.has(id));
    const key = (id) => { const q = P(from.slots.get(id), from.rot); return land ? Math.hypot(xy(q)[0] - land[0], xy(q)[1] - land[1]) : ((q.a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); };
    const rank = new Map([...stay].sort((x, y) => key(x) - key(y)).map((id, k) => [id, k]));
    const begin = fresh.length || departures.length ? SETTLE_AT : 0;
    const total = Math.max(fresh.length ? (fresh.length - 1) * NEXT + ARRIVE : 0,
      departures.length ? (departures.length - 1) * NEXT + LEAVE : 0,
      begin + Math.max(stay.length - 1, 0) * RIPPLE + SETTLE);
    this.anim = { t0: Date.now(), total, from, arrivals, departures, rank, begin, dir };
    const tick = (cx) => {
      if (Date.now() - this.anim.t0 >= this.anim.total) { this.anim = null; cx.notify(); return; }
      cx.notify();
      cx.timer.after(TICK, tick);
    };
    tick(cx);
  }

  // Where every orb is now, in px from the map's centre; null for one not on the map yet.
  places(list, box) {
    const P = PrometheusOrrery.polar, half = box / 2;
    const at = ({ r, a }) => ({ x: r * half * Math.cos(a), y: r * half * Math.sin(a) });
    const out = new Map();
    if (!this.anim) {
      for (const s of list) if (this.slots.has(s.id)) out.set(s.id, at(P(this.slots.get(s.id), this.rot)));
      return out;
    }
    const { t0, from, arrivals, departures, rank, begin, dir } = this.anim, t = Date.now() - t0;
    // The newcomers first: from outside the map (1.45× its radius), swinging round onto the orbit.
    const pulls = [];
    for (const n of arrivals) {
      if (!this.slots.has(n.id) || t < n.start) continue;
      const u = Math.min(1, (t - n.start) / ARRIVE), end = P(this.slots.get(n.id), this.rot);
      const e = easeOut(u);
      const p = at({ r: 1.45 + (end.r - 1.45) * e, a: end.a - n.dir * 2.6 * (1 - e) });
      out.set(n.id, p);
      pulls.push({ p, strength: Math.min(1, u * 1.6) });
    }
    // The leavers: from their old place out past the edge, speeding up, their pull fading as they go.
    for (const d of departures) {
      if (t < d.start || t >= d.start + LEAVE) continue;
      const u = (t - d.start) / LEAVE, e = u * u;
      const p = at({ r: d.from.r + (1.6 - d.from.r) * e, a: d.from.a + d.dir * 1.4 * e });
      out.set(d.id, { ...p, ghost: d.s, fade: 1 - u * u });
      pulls.push({ p, strength: 1 - u });
    }
    // The rest: drawn toward the newcomers (and after the leavers), then sliding round to their new places.
    for (const s of list) {
      if (out.has(s.id) || !from.slots.has(s.id) || !this.slots.has(s.id)) continue;
      const a0 = P(from.slots.get(s.id), from.rot), a1 = P(this.slots.get(s.id), this.rot);
      const u = smooth(Math.max(0, Math.min(1, (t - begin - rank.get(s.id) * RIPPLE) / SETTLE)));
      const da = turn(a1.a - a0.a);
      const sweep = Math.sign(da) === dir || Math.abs(da) < 0.3 ? da : da + dir * 2 * Math.PI * (Math.abs(da) > 2.4 ? 1 : 0);
      const p = at({ r: a0.r + (a1.r - a0.r) * u, a: a0.a + sweep * u });
      for (const q of pulls) {
        const dx = q.p.x - p.x, dy = q.p.y - p.y, d = Math.max(Math.hypot(dx, dy), 1);
        const tug = Math.min(d * 0.45, 2400 / d, 22) * q.strength * (1 - u);
        p.x += (dx / d) * tug; p.y += (dy / d) * tug;
      }
      out.set(s.id, p);
    }
    return out;
  }

  // One space on the map: an orb (with a halo, and a ring when shown), its name beside it.
  // Hover: it grows 40%, and a blue (working or idle) orb turns emerald.
  orb(s, at, box) {
    const moving = Boolean(this.anim);
    const x = box / 2 + at.x, y = box / 2 + at.y;
    const hovered = this.hover === s.id;
    const blue = !s.active && (s.status === "working" || s.status === "idle" || !s.status);
    const color = hovered && blue ? C.emerald : tone(s);
    const size = Math.round((s.active ? 16 : 11) * (hovered ? 1.4 : 1));
    const live = s.status === "working" || s.status === "blocked";
    const drift = draw(`drift:${s.id}`, () => ({ from: rint(-3, -1), to: rint(1, 3), period: rint(2600, 5200), easing: "ease-in-out" }));
    const glow = draw(`glow:${s.id}:${s.status}`, () => ({ from: 0.15, to: s.status === "blocked" ? 0.8 : 0.5, period: s.status === "blocked" ? rint(600, 900) : rint(1400, 2400), easing: "ease-in-out" }));
    const right = x < box * 0.62;
    const sized = (id, d, el) => el.id(`${id}-${s.id}`).absolute().left(-d / 2).top(-d / 2).w(d).h(d).rounded(d);
    const ghost = Boolean(at.ghost);
    return div().id(`orb-${s.id}`).absolute().left(x).top(y).w(0).h(0).when(ghost, (el) => el.opacity(at.fade))
      .child(div().absolute().left(0).top(0).loop("top", drift)
        .child(sized("halo", size * 3.2, div()).bg(ahex(color, hovered ? 0.2 : 0.12)).when(live && !hovered, (el) => el.loop("opacity", glow)))
        .child(sized("aura", size * 1.8, div()).bg(ahex(color, 0.22)))
        .when(s.active, (el) => el.child(sized("ring", size * 2.6, div()).border(1).border_color(ahex(C.emerald, 0.7))))
        .child(sized("core", size, div()).bg(color))
        // The hit area: wider than the dot, so the orb is easy to catch.
        .when(!ghost, (el) => el.child(div().id(`hit-${s.id}`).absolute().left(-15).top(-15).w(30).h(30).rounded(15).cursor_pointer()
          .on_hover((on, cx) => { const next = on ? s.id : this.hover === s.id ? null : this.hover; if (next !== this.hover) { this.hover = next; cx.notify(); } })
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click(() => run("space.select", { id: s.id }))
          .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); menu(s.id); })))
        // Every orb carries its name; the shown one and the hovered one in ice.
        .when(!moving, (el) => el.child(div().absolute().top(-7).when(right, (x) => x.left(size / 2 + 8)).when(!right, (x) => x.right(size / 2 + 8))
          .whitespace_nowrap().font_family(UI).text_size(s.active || hovered ? 12 : 10)
          .text_color(s.status === "blocked" ? C.magenta : s.active || hovered ? C.ice : C.mist)
          .child(s.name.toLowerCase()))));
  }

  // Pollen: motes rising slowly through the map, each at its own pace (drawn once per load).
  motes(box) {
    const list = draw(`motes:${Math.round(box / 20)}`, () => Array.from({ length: 26 }, () => {
      const top = rint(20, box - 10);
      return { left: rint(6, box - 6), top: { from: top, to: top - rint(20, 60), period: rint(5000, 11000), easing: "linear" },
        fade: { from: 0, to: rnd(0.4, 0.9), period: rint(1800, 4200), easing: "ease-in-out" }, d: Math.random() < 0.25 ? 3 : 2 };
    }));
    return list.map((m) => div().absolute().left(m.left).w(m.d).h(m.d).rounded(2).bg(C.cyan).loop("top", m.top).loop("opacity", m.fade));
  }

  orbs(list, box) {
    for (const s of list) this.last.set(s.id, s);
    const at = this.places(list, box);
    const ghosts = [...at.entries()].filter(([, p]) => p.ghost).map(([, p]) => this.orb(p.ghost, p, box));
    return [...list.filter((s) => at.has(s.id)).map((s) => this.orb(s, at.get(s.id), box)), ...ghosts];
  }

  map(list) {
    const box = Math.max(160, Math.round(this.width - 24));
    return div().relative().w(box).h(box).flex_none()
      .children(RINGS.map((f, k) => ring(box, Math.round(box * f), k === 0 ? C.lineHi : C.line)))
      .child(ring(box, Math.round(box * 0.96), ahex(C.line, 0.6), false))
      // Cross-hairs through the core.
      .child(div().absolute().left(box / 2).top(box * 0.08).w(0).h(box * 0.84).border_l(1).border_color(ahex(C.line, 0.5)))
      .child(div().absolute().top(box / 2).left(box * 0.08).h(0).w(box * 0.84).border_t(1).border_color(ahex(C.line, 0.5)))
      .children(this.motes(box))
      // The core: the Engineers' sun, breathing.
      .child(div().absolute().left(box / 2).top(box / 2).w(0).h(0)
        .child(disc(46, div()).bg(ahex(C.cyan, 0.08)).loop("opacity", { from: 0.4, to: 1, period: 3600, easing: "ease-in-out" }))
        .child(disc(24, div()).bg(ahex(C.cyan, 0.2)))
        .child(disc(9, div()).bg(C.ice)))
      .children(this.orbs(list, box));
  }

  // For reorder.js: a MANIFEST row's height plus the list's gap; the lifted row; its empty slot.
  span() { return 30; }
  ghostRow(r) { return this.row(r, { ghost: true }); }
  slot(r) {
    return div().id(`slot-${r.w.id}`).flex_none().relative().h(28).top(this.reorder.shift(r.w.id)).transition("top", SLIDE)
      .rounded(6).border(1).border_dashed().border_color(C.lineHi);
  }

  row(r, look = {}) {
    const s = r.w;
    if (!look.ghost && this.reorder.dragged(s.id)) return this.slot(r);
    const shift = look.ghost ? null : this.reorder.shift(s.id);
    const dragging = this.reorder.live();
    const color = tone(s);
    const tabs = s.tabs?.length ?? 0;
    return h_flex().id(`${look.ghost ? "ghost" : "row"}-${s.id}`).flex_none().relative().h(28).pl(12).pr(10).gap(10).items_center().rounded(6).cursor_pointer()
      .when(s.active && !look.ghost, (el) => el.bg(ahex(C.emerald, 0.07)))
      .when(look.ghost, (el) => el.bg(C.deep).border(1).border_color(C.cyan).shadow_lg().opacity(0.96).cursor_grabbing())
      .when(!dragging, (el) => el.hover((st) => st.bg(ahex(C.cyan, 0.06))))
      // Sliding aside for a dragged row.
      .when(shift !== null, (el) => el.top(shift).transition("top", SLIDE))
      // A press starts a drag; one that doesn't move selects on release (reorder.js).
      .when(!look.ghost, (el) => el
        .on_mouse_down("left", (e, cx) => {
          if (e.click_count === 2) { cx.stop_propagation(); this.reorder.cancel(cx); run("space.rename", { id: s.id }); return; }
          this.reorder.press(r, e, cx);
        })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); menu(s.id); }))
      .when(s.active, (el) => el.child(div().absolute().left(0).top(6).w(2).h(16).rounded(1).bg(C.emerald)))
      .child(div().w(7).h(7).flex_none().rounded(4).bg(color)
        .when(s.status === "blocked", (el) => el.loop("opacity", draw(`rowpulse:${s.id}`, () => ({ from: 0.25, to: 1, period: rint(600, 900) })))))
      .child(div().flex_1().min_w(0).truncate().font_family(UI).text_size(14).font_weight(s.active ? 500 : 300)
        .text_color(s.status === "blocked" ? C.magenta : s.active ? C.ice : C.mist).child(s.name.toUpperCase()))
      .child(div().flex_none().font_family(UI).font_weight(500).text_size(11.5).text_color(C.cyanDim)
        .child(`${two(tabs)} · ${(s.machine ?? "local").toUpperCase()}`));
  }

  // Window keys, in place of the space count: maximize (or back) and quit, round keys as on the pane
  // headers. Quit is guarded: one click arms it (magenta, pulsing), a second within 4 s quits.
  windowKeys() {
    const ICON = (n) => `mods/prometheus-${n === "close" ? "pane" : "orrery"}/icons/${n}.svg`;
    const armed = this.armed === true;
    const key = (id, icon, action, hot = false) => div().id(id).w(24).h(24).flex_none().flex().items_center().justify_center()
      .rounded_full().border(1).border_color(hot ? C.magenta : C.line).cursor_pointer()
      .hover((s) => s.border_color(hot ? C.magenta : C.cyan))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => action(cx))
      .child(svg(ICON(icon)).w(13).h(13).text_color(hot ? C.magenta : C.mist));
    return h_flex().flex_none().gap(6).pb(4)
      .child(key("window-max", window()?.maximized ? "restore" : "max", (cx) => { run("window.maximize"); cx.notify(); }))
      .child(key("window-quit", "close", (cx) => {
        if (this.armed) {
          this.armed = false;
          // macOS keeps running without a window; elsewhere closing the window quits.
          run(window()?.platform === "macos" ? "app.quit" : "window.close");
          return;
        }
        this.armed = true;
        const turn = (this.turn = (this.turn ?? 0) + 1);
        cx.timer.after(4000, (cx) => { if (this.turn === turn && this.armed) { this.armed = false; cx.notify(); } });
        cx.notify();
      }, armed).when(armed, (e) => e.loop("opacity", { from: 0.35, to: 1, period: 500 })));
  }

  // The spaces as rows; moves and the release of a drag are followed window-wide (reorder.js).
  manifest(list) {
    this.rowOf = new Map();
    const rows = this.reorder.arrange(list.map((s) => ({ w: s })));
    const els = rows.map((r) => { const el = this.row(r); this.rowOf.set(el, r); return el; });
    this.reorder.measure(els, this.rowOf);
    return v_flex().id("manifest").relative().flex_1().min_h(0).gap(2).overflow_y_scrollbar().track_scroll(this.scroll)
      .on_window_mouse_move((e, cx) => this.reorder.move(e, cx))
      .on_window_mouse_up("left", (_e, cx) => this.reorder.release(cx))
      .children(els)
      .when(this.reorder.live(), (el) => el.child(this.reorder.ghost()));
  }

  render() {
    const list = spaces();
    return v_flex().id("orrery").size_full().min_h(0).px(12).pt(14).pb(10).gap(10)
      .on_size_change((size, cx) => { if (Math.abs(size.width - this.width) > 1) { this.width = size.width; cx.notify(); } })
      .child(h_flex().flex_none().items_end().gap(10)
        .child(v_flex().flex_1()
          // Hidden button: a click on the wordmark opens the command palette (no cursor or hover cue).
          .child(div().id("wordmark-palette")
            .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); this.paletteWasOpen = Date.now() - (shared("palette-nav.alive")?.at ?? 0) < 700; })
            // A press while the palette is open dismisses it (the press outside it may already have): don't open it again.
            .on_click(() => (layoutOptions().palette !== "palette-nav" ? run("app.palette")
              : this.paletteWasOpen ? run("overlay.close", { id: shared("palette-nav.alive")?.overlay }) : run("mod.open", { name: "palette-nav" }))).font_family(WORDMARK).text_size(17).line_height(1.3).whitespace_nowrap().text_color(C.ice).child(spread("PROMETHEUS")))
          .child(div().font_family(UI).font_weight(500).text_size(11.5).text_color(C.mist).child("ORRERY · STAR MAP · LV-223")))
        .child(this.windowKeys()))
      .child(h_flex().flex_none().justify_center().child(this.map(list)))
      .child(div().flex_none().h(0).border_t(1).border_color(C.line))
      .child(div().flex_none().font_family(TITLE).text_size(10).text_color(C.cyanDim).child(spread("MANIFEST")))
      .child(this.manifest(list))
      .child(div().id("space-new").flex_none().h(26).flex().items_center().justify_center().rounded(13).border(1).border_color(C.line)
        .font_family(TITLE).text_size(10).text_color(C.mist).cursor_pointer().hover((st) => st.border_color(C.cyan).text_color(C.ice))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => run("space.new")).child(spread("+ NEW SPACE")));
  }
}
