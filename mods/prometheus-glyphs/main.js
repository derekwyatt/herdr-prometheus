// Prometheus touch wall for the `Prometheus` layout: the tabs as the Engineers' stone control
// pads, a carved glyph on each whose grooves light up under the hand.
//   [◐ ORRERY]  [⟊ CLAUDE CODE]  [⟟ ZSH]  [⟒ REVIEW •]  [+]  ─ · ─ · ─  FILES DIFF MD …  [HYP.SL ◑]
// Each tab's glyph is its own (from its id), one of sixteen in ./glyphs. The shown tab's pad
// is lit: grooves cyan, a cyan underglow line. Working: the glyph shimmers. Done: a yellow mote.
// Blocked: magenta, pulsing. Behavior kept from `tabs` (via the themed headers): drag to
// reorder, double-click to rename, right-click menu, scroll to switch, per-space side panel
// memory. ORRERY and HYP.SL fold away the spaces and the agents; STACK docks them split (orrery
// left, HYP.SL right) or stacked (both in the left column). It also opens the wake-up
// (prometheus-boot) the first time the layout shows in an app run.

import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, run, openOverlay, shared, setShared, layout, layoutOptions, nextCommand, focused } from "herdr";
import { TabDrag } from "./tabdrag.js";

const C = { void: "#03050a", stone: "#0f1215", stoneHi: "#1a1f23", line: "#16323d", lineHi: "#2a6276", cyan: "#7fe9ff",
  cyanDim: "#3c8fa6", ice: "#dff9ff", mist: "#8aa3ad", yellow: "#e8d23a", emerald: "#3cf0a0", magenta: "#ff3fb4", magentaBg: "#2a0a1e" };
const TITLE = "Syncopate";
const UI = "Jura";
const NBSP = " ";
const rint = (a, b) => Math.round(a + Math.random() * (b - a));
const ahex = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, "0");
const spread = (s) => [...String(s)].map((ch) => (ch === " " ? NBSP + NBSP : ch)).join(NBSP);
const drawn = new Map();
const draw = (key, make) => {
  if (!drawn.has(key)) { if (drawn.size > 400) drawn.clear(); drawn.set(key, make()); }
  return drawn.get(key);
};
function glyphOf(id) {
  let h = 2166136261;
  for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return `mods/prometheus-glyphs/glyphs/g${String((h >>> 0) % 16).padStart(2, "0")}.svg`;
}

// Side panel widths: Markdown reads better wide.
const PANEL_PX = { files: 368, changes: 368, markdown: 640, "markdown-local": 640 };
// The side panel's Markdown block: the layout's "markdown" option picks md-review ("markdown", the
// standard one) or markdown-panel ("markdown-local"); the other one stays hidden, so its mod may be missing.
const mdChild = () => (layoutOptions().markdown === "markdown-panel" ? "markdown-local" : "markdown");
// Add-on keys (layout options, on unless switched off in Settings > Look).
const addOn = (key) => layoutOptions()[key] !== false;
// px: the width this space last had for this panel (local change), else the panel's default.
const showPanel = (id, px) => {
  run("layout.select", { stack: "panel-body", child: id });
  run("layout.resize", { id: "panel", px: px ?? PANEL_PX[id] ?? 368 });
  run("layout.show", { id: "panel" });
};
function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}
// Docking. Split: the "sidebar" column holds the orrery, the "monitor" column HYP.SL. Stacked:
// "monitor" stays hidden and "sidebar" holds the orrery over "agents-docked", a second HYP.SL.
const DOCK = "prometheus.dock";
const dockMode = () => (shared(DOCK) === "stacked" ? "stacked" : "split");
const isShown = (id, root = layout()) => { const n = find(root, id); return Boolean(n && !n.hidden); };
const shownNow = (root, mode) => (mode === "stacked"
  ? { index: isShown("sidebar", root) && isShown("spaces", root), lapd: isShown("sidebar", root) && isShown("agents-docked", root) }
  : { index: isShown("sidebar", root), lapd: isShown("monitor", root) });
const set = (id, on) => run(on ? "layout.show" : "layout.hide", { id });
const place = (mode, { index, lapd }) => {
  if (mode === "stacked") {
    set("monitor", false); set("spaces", index); set("agents-docked", lapd); set("sidebar", index || lapd);
  } else {
    set("agents-docked", false); set("spaces", true); set("sidebar", index); set("monitor", lapd);
  }
};
const toggleSide = (which) => {
  const mode = dockMode(), s = shownNow(layout(), mode);
  place(mode, { ...s, [which]: !s[which] });
};
const switchDock = () => {
  if (!find(layout(), "agents-docked")) return;
  const mode = dockMode(), next = mode === "split" ? "stacked" : "split";
  const s = shownNow(layout(), mode);
  setShared(DOCK, next);
  place(next, { index: s.index, lapd: true });
};
const toggleMarkdown = () => {
  const root = layout(), panel = find(root, "panel"), body = find(root, "panel-body");
  if (panel && !panel.hidden && body?.active === mdChild()) run("layout.hide", { id: "panel" });
  else showPanel(mdChild());
};
const timelineOn = () => {
  const f = focused();
  return Boolean(f?.tab && panes().some((p) => p.tab === f.tab && p.mod === "over9k-prompts"));
};

// The Questions window (the questions mod: what Claude asked in passing). Its key lights while the
// window is up and counts the open questions; the mod keeps both in shared state.
const questionsOn = () => shared("questions.shown") === true;
const questionsLabel = () => {
  const n = Number(shared("questions.open")) || 0;
  return n ? `QUESTIONS ${n}` : "QUESTIONS";
};
const toggleQuestions = () => run("mod.open", { name: "questions" });

export default class PrometheusGlyphs extends View {
  init(_props, cx) {
    this.tabdrag = new TabDrag(8); // dragging tabs to reorder them (tabdrag.js)
    this.scroll = ScrollHandle.new(); // keeps the shown tab in view as you cycle (as the shipped `tabs` does)
    this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
    // Local change: each space remembers how wide you dragged each panel ({ space: { panel: px } }).
    try { this.sizes = JSON.parse(localStorage.getItem("panel-sizes") ?? "{}"); } catch { this.sizes = {}; }
    // Keys (keys.json, layout:Prometheus): ctrl-shift-m the Markdown panel, ctrl-shift-b the
    // orrery, ctrl-shift-a HYP.SL, ctrl-shift-d split/stacked docking.
    const COMMANDS = { markdown: toggleMarkdown, index: () => toggleSide("index"), lapd: () => toggleSide("lapd"), dock: switchDock };
    cx.spawn(async (cx) => { for (;;) { COMMANDS[await nextCommand()]?.(); cx.notify(); } });
    if (!globalThis.prometheusBooted) {
      globalThis.prometheusBooted = true;
      cx.timer.after(60, () => openOverlay({ mod: "prometheus-boot", kind: "dialog", modal: true, frame: "none", width: 1, height: 1 }));
    }
  }

  syncPanel(space, panel, body, enabled) {
    if (!space || !panel) return;
    // panel-head's zoom hides the terminal area; if the panel is gone or back to a plain width, bring it back.
    if (find(layout(), "main")?.hidden && (panel.hidden || panel.size?.px)) run("layout.show", { id: "main" });
    const now = panel.hidden ? null : body?.active ?? null;
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = enabled.includes(stored) ? stored : null;
        this.shownNow = want;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000, px: want ? this.sizes[space.id]?.[want] ?? PANEL_PX[want] ?? 368 : null };
          if (want) showPanel(want, this.sizes[space.id]?.[want]);
          else run("layout.hide", { id: "panel" });
          return;
        }
        // The same panel is open in both spaces: give it this space's width.
        const mine = want ? this.sizes[space.id]?.[want] : null;
        if (mine && mine !== panel.size?.px) {
          this.pending = { want, until: Date.now() + 1000, px: mine };
          run("layout.resize", { id: "panel", px: mine });
          return;
        }
      }
    }
    if (this.pending) {
      const settling = this.pending.want !== now || (this.pending.px && this.pending.px !== panel.size?.px);
      if (settling && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    // A panel just opened here by something that doesn't know this space's width for it (a rail
    // key, a link, a panel key of another mod): give it that width.
    const opened = now && now !== this.shownNow;
    this.shownNow = now;
    const kept = opened ? this.sizes[space.id]?.[now] : null;
    if (kept && panel.size?.px && Math.round(panel.size.px) !== kept) {
      this.pending = { want: now, until: Date.now() + 1000, px: kept };
      run("layout.resize", { id: "panel", px: kept });
      return;
    }
    // Settled in this space: note the open panel's width whenever it changes (a drag of its edge).
    const px = now ? Math.round(panel.size?.px ?? 0) : 0;
    if (px > 0 && this.sizes[space.id]?.[now] !== px) {
      this.sizes[space.id] = { ...this.sizes[space.id], [now]: px };
      localStorage.setItem("panel-sizes", JSON.stringify(this.sizes));
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  // A small round control: a hairline pill, lit cyan when on.
  key(id, label, action, on = false) {
    return div().id(id).h(24).px(12).flex_none().flex().items_center().rounded(12).border(1)
      .border_color(on ? ahex(C.cyan, 0.7) : C.line).when(on, (el) => el.bg(ahex(C.cyan, 0.1)))
      .font_family(TITLE).text_size(10).text_color(on ? C.ice : C.mist).cursor_pointer()
      .hover((s) => s.border_color(C.cyan).text_color(C.ice))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(spread(label));
  }

  render() {
    const space = spaces().find((p) => p.active);
    const shown = this.tabdrag.arrange(space?.tabs ?? []);
    const ps = panes();
    // Scroll the row so the shown tab stays in view when it changes (tab.next/prev, a click, a move).
    const active = shown.findIndex((c) => c.active);
    if (shown[active]?.id !== this.selected || active !== this.selectedIndex) {
      this.selected = shown[active]?.id; this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const reveal = (_size, cx) => { if (active >= 0) { this.scroll.scroll_to_item(active); cx.notify(); } };

    const pad = (c, i) => {
      const program = ps.find((p) => p.tab === c.id && p.program?.agent)?.program ?? ps.find((p) => p.tab === c.id)?.program;
      const name = /^(tb)?\d+$/.test(c.name) ? program?.name ?? "Terminal" : c.name;
      const blocked = c.status === "blocked";
      const lit = c.active;
      const ink = blocked ? C.magenta : lit ? C.ice : C.mist;
      const groove = blocked ? C.magenta : lit ? C.cyan : C.lineHi;
      return h_flex().id(`tab-${c.id}`).relative().h(40).pl(10).pr(14).gap(9).flex_none().items_center().rounded(10)
        .border(1).border_color(blocked ? C.magenta : lit ? ahex(C.cyan, 0.55) : C.stoneHi)
        .bg(blocked ? C.magentaBg : lit ? "#0d2129" : C.stone)
        .cursor_pointer().hover((s) => s.border_color(blocked ? C.magenta : C.lineHi))
        // A rename or status mark on this or an earlier tab can push the shown one out.
        .when(i <= active, (el) => el.on_size_change(reveal))
        .when(blocked, (el) => el.loop("opacity", draw(`pulse:${c.id}`, () => ({ from: 0.35, to: 1, period: rint(700, 1000) }))))
        .on_mouse_down("left", (e, cx) => this.tabdrag.press(c, shown, e, cx))
        .on_window_mouse_move((e) => this.tabdrag.see(c.id, e))
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        // The carved glyph; its grooves glow when lit, shimmer while working.
        .child(svg(glyphOf(c.id)).w(22).h(22).flex_none().text_color(groove)
          .when(c.status === "working", (el) => el.loop("opacity", draw(`shimmer:${c.id}`, () => ({ from: 0.35, to: 1, period: rint(900, 1500), easing: "ease-in-out" })))))
        .child(v_flex().gap(3)
          .child(div().max_w(200).truncate().font_family(UI).text_size(13).font_weight(lit ? 500 : 300).text_color(ink)
            .child((c.zoomed ? `${name} (zoom)` : name).toUpperCase()))
          .child(div().h(1).w_full().bg(lit || blocked ? ahex(groove, 0.8) : C.stoneHi)))
        .when(c.status === "done", (el) => el.child(div().w(6).h(6).rounded(3).bg(C.yellow)));
    };

    const root = layout();
    const panel = find(root, "panel"), body = find(root, "panel-body");
    const skillsgate = find(root, "skillsgate-panel");
    const enabled = [...(shared("workspace.panels") ?? ["files", "changes"]), mdChild()];
    this.syncPanel(space, panel, body, enabled);
    const mode = dockMode(), sides = shownNow(root, mode);
    const lapdKey = () => this.key("side-lapd", mode === "stacked" ? "◑ HYP.SL" : "HYP.SL ◑", () => toggleSide("lapd"), sides.lapd);
    const panelKey = (id, label) => {
      const on = panel && !panel.hidden && body?.active === id;
      return this.key(`panel-${id}`, label, () => (on ? run("layout.hide", { id: "panel" }) : showPanel(id, this.sizes[space?.id]?.[id])), on);
    };

    return h_flex().size_full().min_w(0).gap(10).items_center()
      .on_scroll_wheel((e) => { if (Math.abs(e.delta.y) >= 1) run(e.delta.y > 0 ? "tab.prev" : "tab.next"); })
      .child(this.key("side-index", "◐ ORRERY", () => toggleSide("index"), sides.index))
      // Stacked, HYP.SL lives in the left column, so its key moves left beside ORRERY's.
      .when(mode === "stacked", (el) => el.child(lapdKey()))
      .child(h_flex().id("tab-scroll").flex_1().min_w(0).items_center().gap(8).overflow_x_scrollbar().track_scroll(this.scroll)
          .on_size_change(reveal)
          // A press on a tab starts a drag; moves and the release are followed window-wide (tabdrag.js).
          .on_window_mouse_move((e, cx) => this.tabdrag.move(e, cx))
          .on_window_mouse_up("left", (_e, cx) => this.tabdrag.release(cx))
        .children(shown.map((c, i) => this.tabdrag.place(pad(c, i), c.id)))
        .child(div().id("tab-new").w(40).h(40).flex_none().flex().items_center().justify_center().rounded(10)
          .border(1).border_color(C.stoneHi).bg(C.stone).font_family(UI).font_weight(300).text_size(22).text_color(C.mist)
          .cursor_pointer().hover((s) => s.border_color(C.cyan).text_color(C.ice))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click(() => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 })).child("+"))
        // A tendril with nodes, running to the controls.
        .child(h_flex().flex_1().min_w(30).items_center().justify_between().px(6)
          .children(Array.from({ length: 9 }, (_, k) => (k % 2 === 0
            ? div().w(4).h(4).flex_none().rounded(2).bg(C.lineHi)
            : div().flex_1().h(1).bg(C.line))))))
      .when(enabled.includes("files"), (el) => el.child(panelKey("files", "FILES")))
      .when(enabled.includes("changes"), (el) => el.child(panelKey("changes", "DIFF")))
      .child(panelKey(mdChild(), "MD"))
      .when(Boolean(skillsgate) && addOn("skillsgate"), (el) => el.child(this.key("panel-skillsgate", "SKILLS",
        () => run("layout.toggle", { id: "skillsgate-panel" }), !skillsgate.hidden)))
      .when(addOn("timeline"), (el) => el.child(this.key("panel-timeline", "TIMELINE", () => run("mod.open", { name: "timeline-toggle" }), timelineOn())))
      .when(addOn("questions"), (el) => el.child(this.key("questions", questionsLabel(), toggleQuestions, questionsOn())))
      .when(mode !== "stacked", (el) => el.child(lapdKey()))
      .when(Boolean(find(root, "agents-docked")), (el) => el.child(this.key("dock", "STACK", switchDock, mode === "stacked")));
  }
}
