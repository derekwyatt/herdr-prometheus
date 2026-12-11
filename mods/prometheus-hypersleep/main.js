// HYP.SL for the `Prometheus` layout: each agent is a crew member in a hypersleep pod, on the
// cyan holographic glass of the Prometheus medbay: thin type, luminous bands, nothing CRT about it.
//   HYP.SL  HYPERSLEEP · CREW                                   04:17
//                                                          28 NOV 2093
//   ╭────────────────────────────────────────────╮
//   │ (o) SPACE / PROGRAM                 DREAM STATE │   (working: the halo breathes)
//   │ ┌ grid ──────────────────────────────────┐ │
//   │ │ ∿∿∿∿∿∿∿  smooth (cyan)                  │ │   three overlaid bands drifting sideways,
//   │ │ ─╱╲─╱╲──  eeg (emerald)        ▌pulse   │ │   and a magnification bar sweeping across
//   │ │ ──╱╲────  pulse (yellow)                │ │
//   │ └────────────────────────────────────────┘ │
//   │ POD 0x3A7 · TAB                              │
//   ╰────────────────────────────────────────────╯
//   CREW 04 · DREAMING 01 · NEEDS YOU 01
// Words: working DREAM STATE (cyan, the waves run and the magnifier sweeps about once a second),
// idle CRYO SLEEP (dim cyan, flattened waves at a third of the pace), done REVIVED (yellow, all
// bands yellow at 70%), blocked AWAKE · NEEDS YOU (magenta, pulsing, bands magenta).
// Order: blocked first, then working, done, idle. Click: focus its pane. Focused pod: cyan border.
// Idle agents on an outdated Claude Code carry a RETIRE pill in place of the word.
// The layout draws the block's panel; the clock is a data timer that redraws only on a new minute.

import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, run, setAgentOrder, shared, settings, window } from "herdr";

const C = { void: "#03050a", deep: "#060b12", line: "#16323d", lineHi: "#2a6276",
  cyan: "#7fe9ff", cyanDim: "#3c8fa6", ice: "#dff9ff", mist: "#8aa3ad",
  yellow: "#e8d23a", yellowDim: "#6e6418", emerald: "#3cf0a0", emeraldDim: "#1d7a52",
  magenta: "#ff3fb4", magentaBg: "#2a0a1e" };
const TITLE = "Syncopate";
const UI = "Jura";
const PULSE = { from: 0.35, to: 1, period: 1000 };
const WORD = { working: "DREAM STATE", blocked: "AWAKE · NEEDS YOU", done: "REVIVED", idle: "CRYO SLEEP" };
const RANK = { blocked: 0, working: 1, done: 2, idle: 3 };
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const BANDS = [
  { name: "smooth", color: C.cyan, min: 2600, max: 4200 },
  { name: "eeg", color: C.emerald, min: 1500, max: 2600 },
  { name: "pulse", color: C.yellow, min: 1800, max: 3000 },
];
// Wide unseen text that pushes a wave strip out of its window (see bands). It must be wider than the
// furthest a strip reaches back (one PERIOD of swing plus up to one PERIOD of starting offset) and the
// window together, or the hidden copy shows through on top of the shown one: 600 letters is over 5000 px.
const SHOVE = "M".repeat(600);
// Length of one wave file, and so of one swing (see bands).
const PERIOD = 960;
const seedOf = (text) => [...String(text)].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7);
const two = (n) => String(n).padStart(2, "0");
const ahex = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, "0");
const hash = (s) => {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
};
const serial = (a) => `POD 0x${(hash(a.address) % 4096).toString(16).toUpperCase().padStart(3, "0")}`;
const retirePill = () => h_flex().flex_none().h(16).px(8).rounded(8).bg(C.yellow).items_center().justify_center()
  .child(div().font_family(TITLE).text_size(10).line_height(1).text_color(C.void).child("RETIRE"));

// Random motion, drawn once per key and kept (a loop whose numbers change on redraw restarts).
const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.round(rnd(a, b));
const drawn = new Map();
const draw = (key, make) => {
  if (!drawn.has(key)) { if (drawn.size > 600) drawn.clear(); drawn.set(key, make()); }
  return drawn.get(key);
};
const pulse = (key, min = 700, max = 1400) => draw(`pulse:${key}`, () => ({ ...PULSE, period: rint(min, max) }));

const clockNow = () => {
  const d = new Date();
  return { time: `${two(d.getHours())}:${two(d.getMinutes())}`, date: `${two(d.getDate())} ${MONTHS[d.getMonth()]} 2093` };
};

export default class PrometheusHypersleep extends View {
  init(_props, cx) {
    this.widths = {};
    this.clock = clockNow();
    cx.timer.every(10000, (cx) => {
      if (window()?.visible === false) return;
      const next = clockNow();
      if (next.time !== this.clock.time || next.date !== this.clock.date) { this.clock = next; cx.notify(); }
    });
  }

  // Three bands, each a strip of 960 px svgs (waves/waves.py: one seamless, irregular stretch of trace
  // each, in three variants) that only ever moves left, new trace coming in from the right. A pod picks
  // its variants and where along them it starts from its address, so pods differ from one another.
  // A loop() can only swing there and back, so each band is two copies of the strip swinging one
  // whole stretch (PERIOD) in opposite phase: while one glides left the other glides back right, and
  // only the one gliding left is shown. They swap at the turn, where both sit a whole stretch apart
  // and look the same. What hides a copy is a spacer in front of it whose text (unseen) is empty for
  // half the swing and very wide for the other half (frames), which pushes the copy out of the
  // clipped window. frames and loop keep the same native clock. Loop distances are window px.
  bands(key, st) {
    const zoom = settings().zoom ?? 1;
    const live = st === "working";
    const mul = live ? 1 : 3;
    return BANDS.flatMap((b, i) => {
      const color = st === "blocked" ? C.magenta : st === "done" ? ahex(C.yellow, 0.7) : b.color;
      const pick = seedOf(`${key.split(":")[0]}:${i}`);
      const file = `${b.name}${live ? "" : "-low"}-${"abc"[pick % 3]}`;
      const start = (pick >> 3) % PERIOD;
      // Half the swing: the time one stretch takes to pass (min/max are for 240 px of it).
      const half = draw(`band:${key}:${i}`, () => Math.round(rint(b.min, b.max) * mul * PERIOD / 240));
      const copy = (second) => h_flex().absolute().top(i * 14).left(0).h(14).overflow_hidden()
        .child(div().flex_none().h(14).whitespace_nowrap().text_size(14).text_color("#00000000")
          .frames(second ? [SHOVE, ""] : ["", SHOVE], half))
        .child(div().relative().flex_none().w(PERIOD * 2).h(14)
          .child(h_flex().absolute().top(0).left(0).h(14)
            .loop("left", draw(`bandloop:${key}:${i}:${zoom}:${second}`, () => (second
              ? { from: -PERIOD * zoom, to: 0, period: half * 2, easing: "linear" }
              : { from: 0, to: -PERIOD * zoom, period: half * 2, easing: "linear" })))
            .child(h_flex().relative().left(-start).h(14)
              .children([0, 1, 2].map(() => svg(`mods/prometheus-hypersleep/waves/${file}.svg`)
                .flex_none().w(PERIOD).h(14).text_color(color))))));
      return [copy(false), copy(true)];
    });
  }

  // The magnification pulse: a soft bar sweeping across the window about every two seconds.
  magnifier(a, st) {
    const zoom = settings().zoom ?? 1;
    const width = this.widths[a.address] ?? 260;
    return div().absolute().top(0).left(0).w(14).h(42).bg("#7fe9ff1f").flex().justify_center()
      .loop("left", draw(`mag:${a.address}:${width}:${zoom}`, () => ({ from: -20 * zoom, to: width, period: rint(2000, 2600), easing: "linear" })))
      .child(div().w(1).h_full().bg("#7fe9ff66"));
  }

  window(a, st) {
    const key = `${a.address}:${st}`;
    return div().id(`wave-${a.address}`).relative().w_full().h(42).flex_none().overflow_hidden()
      .on_size_change((size, cx) => {
        const w = Math.round(size.width);
        if (w > 0 && this.widths[a.address] !== w) { this.widths[a.address] = w; cx.notify(); }
      })
      .children([25, 50, 75].map((p) => div().absolute().left(0).top(Math.round(42 * p / 100)).w_full().h(0).border_t(1).border_color(C.line)))
      .children(this.bands(key, st))
      .when(st === "working", (el) => el.child(this.magnifier(a, st)));
  }

  orb(a, st, color) {
    const beats = st === "working" || st === "blocked";
    const halo = div().absolute().top(0).left(0).w(18).h(18).rounded(9).bg(ahex(color, 0.25))
      .when(beats, (el) => el.loop("opacity", pulse(`halo:${a.address}:${st}`, 900, 1700)));
    return div().relative().w(18).h(18).flex_none().flex().items_center().justify_center()
      .child(halo)
      .child(div().w(10).h(10).flex_none().rounded(5).bg(color));
  }

  pod(a) {
    const st = a.status;
    const retire = st === "idle" && Boolean(this.outdated?.has(a.address));
    const hot = st === "blocked";
    const color = hot ? C.magenta : st === "working" ? C.cyan : st === "done" ? C.yellow : C.cyanDim;
    const ink = hot ? C.magenta : a.focused ? C.ice : C.mist;
    const name = [a.space_name, a.pane_name ?? a.program?.name ?? a.tab_name].filter(Boolean).join(" / ").toUpperCase();
    return v_flex().id(`pod-${a.address}`).flex_none().relative().rounded(10).border(1).px(12).py(10).gap(8).cursor_pointer()
      .border_color(a.focused ? C.cyan : C.line)
      .bg(a.focused ? "#103040aa" : "#0a1a2299")
      .hover((s) => s.border_color(C.lineHi))
      .on_click(() => run("pane.focus", { pane: a.pane }))
      .child(h_flex().items_center().gap(10)
        .child(this.orb(a, st, color))
        .child(div().flex_1().min_w(0).truncate().font_family(UI).text_size(14).line_height(1).text_color(ink).child(name))
        .child(retire ? retirePill() : div().flex_none().font_family(TITLE).text_size(10).line_height(1).text_color(color)
          .when(hot, (el) => el.loop("opacity", pulse(a.address))).child(WORD[st] ?? "")))
      .child(h_flex().w_full().child(div().flex_1().min_w(0).child(this.window(a, st))))
      .child(div().font_family(UI).font_weight(500).text_size(11).text_color(C.mist).child(`${serial(a)} · ${a.tab_name ?? ""}`));
  }

  render() {
    const list = [...agents()].sort((x, y) => (RANK[x.status] ?? 9) - (RANK[y.status] ?? 9));
    setAgentOrder(list.map((a) => a.address));
    this.outdated = new Set(shared("claude-restart.outdated") ?? []);
    const count = (s) => list.filter((a) => a.status === s).length;
    const need = count("blocked");
    return v_flex().id("hypersleep").size_full().py(12).gap(10)
      .child(h_flex().flex_none().px(12).items_center().gap(8)
        .child(v_flex().flex_1().min_w(0).gap(4)
          .child(div().font_family(TITLE).text_size(11).line_height(1).text_color(C.cyan)
            .loop("opacity", draw("glow", () => ({ from: 0.55, to: 1, period: rint(2800, 4200), easing: "ease-in-out" }))).child("HYP.SL"))
          .child(div().font_family(UI).font_weight(500).text_size(11.5).text_color(C.mist).child("HYPERSLEEP · CREW")))
        .child(v_flex().flex_none().items_end().gap(2)
          .child(div().font_family(UI).font_weight(300).text_size(22).line_height(1).text_color(C.ice).child(this.clock.time))
          .child(div().font_family(UI).font_weight(500).text_size(11).text_color(C.mist).child(this.clock.date))))
      .child(div().flex_none().mx(12).h(0).border_t(1).border_color(C.line))
      .child(v_flex().id("pods").flex_1().min_h(0).gap(10).px(12).overflow_y_scrollbar()
        .children(list.map((a) => this.pod(a)))
        .when(!list.length, (el) => el.child(div().py(8).font_family(UI).font_weight(500).text_size(12).text_color(C.mist).child("NO CREW IN HYPERSLEEP"))))
      .child(div().flex_none().mx(12).h(0).border_t(1).border_color(C.line))
      .child(h_flex().flex_none().px(12).gap(8).font_family(UI).font_weight(500).text_size(11.5).text_color(C.mist)
        .child(`CREW ${two(list.length)} · DREAMING ${two(count("working"))} ·`)
        .child(div().text_color(need ? C.magenta : C.mist).when(need > 0, (el) => el.loop("opacity", pulse("need")))
          .child(`NEEDS YOU ${two(need)}`)));
  }
}
