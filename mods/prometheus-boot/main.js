// Prometheus wake-up: a full-window dialog the touch wall opens once per app run. Three stages, 7 s:
//   1 POLLEN    0.0–1.8 s  darkness; motes of light drift up and brighten, as in the Orrery room
//   2 ORRERY    1.8–4.4 s  the star map: dashed rings, a breathing core, orbiting spheres, one lit
//                          emerald (Earth); PROMETHEUS across it
//   3 HELLO     4.4–7.0 s  the Weyland broadcast on the bridge: a yellow scaffold cube of
//                          translucent panels and "HELLO." — then NO RESPONSE LOGGED
// Then it closes itself. A click or Esc skips it. Replay it:
// `herdr-app do mod.open --name prometheus-boot`. The stage changes are one-shot timers; the
// motes, the core and the glow are native animations (they cycle, so their phase doesn't matter).

import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { props, closeOverlay, spaces, agents } from "herdr";

const C = { void: "#03050a", line: "#16323d", lineHi: "#2a6276", cyan: "#7fe9ff", cyanDim: "#3c8fa6", ice: "#dff9ff",
  mist: "#8aa3ad", yellow: "#e8d23a", emerald: "#3cf0a0" };
const TITLE = "Syncopate";
const UI = "Jura";
const NBSP = " ";
const STAGES = [1800, 4400, 7000];
const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.round(rnd(a, b));
const ahex = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, "0");
const spread = (s) => [...String(s)].map((ch) => (ch === " " ? NBSP + NBSP : ch)).join(NBSP);
const disc = (d, el) => el.absolute().left(-d / 2).top(-d / 2).w(d).h(d).rounded(d / 2);

export default class PrometheusBoot extends View {
  init(_props, cx) {
    this.stage = 0;
    this.motes = Array.from({ length: 120 }, () => {
      const top = rint(0, 1400);
      return { left: rint(0, 2600), d: Math.random() < 0.2 ? 4 : 2, top: { from: top, to: top - rint(60, 200), period: rint(4000, 9000), easing: "linear" },
        fade: { from: 0, to: rnd(0.3, 1), period: rint(1200, 3600), easing: "ease-in-out" } };
    });
    STAGES.forEach((ms, i) => cx.timer.after(ms, (cx) => {
      if (i === STAGES.length - 1) return this.close();
      this.stage = i + 1;
      cx.notify();
    }));
    this.handle = cx.focus_handle();
    cx.timer.after(30, () => this.handle.focus());
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    closeOverlay(props().overlay);
  }

  pollen(color = C.cyan) {
    return div().absolute().top(0).left(0).size_full().overflow_hidden()
      .children(this.motes.map((m) => div().absolute().left(m.left).w(m.d).h(m.d).rounded(2).bg(color).loop("top", m.top).loop("opacity", m.fade)));
  }

  orrery() {
    const D = 640;
    const ring = (d, color) => div().absolute().left((D - d) / 2).top((D - d) / 2).w(d).h(d).rounded(d / 2).border(1).border_color(color).border_dashed();
    const n = Math.max(5, Math.min(12, spaces().length + 4));
    const orbs = Array.from({ length: n }, (_, i) => {
      const r = [0.3, 0.48, 0.66, 0.84][i % 4] * D / 2, a = i * Math.PI * (3 - Math.sqrt(5)) - Math.PI / 2;
      const earth = i === 2;
      const color = earth ? C.emerald : C.cyan;
      const size = earth ? 22 : rint(8, 14);
      return div().absolute().left(D / 2 + r * Math.cos(a)).top(D / 2 + r * Math.sin(a)).w(0).h(0)
        .child(disc(size * 3, div()).bg(ahex(color, 0.12)).loop("opacity", { from: 0.3, to: 1, period: rint(1400, 2600), easing: "ease-in-out" }))
        .child(disc(size * 1.7, div()).bg(ahex(color, 0.25)))
        .when(earth, (el) => el.child(disc(size * 2.6, div()).border(1).border_color(C.emerald)))
        .child(disc(size, div()).bg(color));
    });
    return v_flex().size_full().items_center().justify_center().gap(30)
      .child(div().relative().w(D).h(D).flex_none()
        .children([0.3, 0.48, 0.66, 0.84].map((f, k) => ring(Math.round(D * f), k === 0 ? C.lineHi : C.line)))
        .child(div().absolute().left(D / 2).top(D / 2).w(0).h(0)
          .child(disc(120, div()).bg(ahex(C.cyan, 0.07)).loop("opacity", { from: 0.3, to: 1, period: 2400, easing: "ease-in-out" }))
          .child(disc(56, div()).bg(ahex(C.cyan, 0.18)))
          .child(disc(20, div()).bg(C.ice)))
        .children(orbs))
      .child(div().font_family(TITLE).text_size(30).text_color(C.ice).child(spread("PROMETHEUS")));
  }

  hello() {
    const S = 300;
    // The scaffold cube in an oblique view (./cube.svg): front face, back face up-right, joining edges.
    const panel = (x, y, w, h, a) => div().absolute().left(x).top(y).w(w).h(h).bg(ahex(C.yellow, a)).border(1).border_color(ahex(C.yellow, 0.35));
    const sp = spaces().length, ag = agents().length;
    return v_flex().size_full().items_center().justify_center().gap(36)
      .child(div().relative().w(S + 90).h(S + 90).flex_none()
        .child(svg("mods/prometheus-boot/cube.svg").absolute().left(0).top(0).w(S + 90).h(S + 90).text_color(C.yellow))
        .child(panel(40, 140, 150, 110, 0.10)).child(panel(120, 70, 130, 170, 0.07)).child(panel(170, 200, 160, 120, 0.12))
        .child(h_flex().absolute().left(0).top(90).w(S).h(S).items_center().justify_center()
          .child(div().font_family(UI).font_weight(300).text_size(64).text_color(C.ice).child("HELLO."))))
      .child(v_flex().items_center().gap(8)
        .child(div().font_family(TITLE).text_size(13).text_color(C.yellow).child(spread("WEYLAND CORP · PROMETHEUS · 2093")))
        .child(div().font_family(UI).text_size(15).text_color(C.mist).child(`${sp} SPACE${sp === 1 ? "" : "S"} · ${ag} CREW IN HYPERSLEEP`))
        .child(div().font_family(UI).text_size(13).text_color(C.cyanDim).loop("opacity", { from: 0.2, to: 1, period: 900 })
          .child("NO RESPONSE LOGGED · OPENING LAYOUT PROMETHEUS")));
  }

  render() {
    const screen = [() => div(), () => this.orrery(), () => this.hello()][this.stage]();
    return div().id("prometheus-boot").relative().size_full().bg(C.void).cursor_pointer().overflow_hidden()
      .track_focus(this.handle)
      .on_key_down((e) => { if (e.key === "escape") this.close(); })
      .on_click(() => this.close())
      .child(this.pollen(this.stage === 2 ? C.yellow : C.cyan))
      .child(div().absolute().top(0).left(0).size_full().child(screen));
  }
}
