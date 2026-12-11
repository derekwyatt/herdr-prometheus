// Prometheus alert: the MedPod emergency screen, floating over the work area (top centre)
// only while an agent is blocked.
//   ● M E D P O D · E M E R G E N C Y                     WAITING 03:12
//   HERDR / CLAUDE CODE
//   Please verbally state the nature of your request.                [ RESPOND ]
// Glass card with a magenta hairline frame and a slow magenta glow breathing behind the text.
// The clock counts UP from when each agent was first seen blocked (1 s data timer, only while
// something is blocked). RESPOND focuses that agent's pane.

import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, run, window } from "herdr";

const C = { void: "#03050a", deep: "#060b12", line: "#16323d", lineHi: "#2a6276",
  cyan: "#7fe9ff", cyanDim: "#3c8fa6", ice: "#dff9ff", mist: "#8aa3ad",
  yellow: "#e8d23a", yellowDim: "#6e6418", emerald: "#3cf0a0", emeraldDim: "#1d7a52",
  magenta: "#ff3fb4", magentaBg: "#2a0a1e" };
const TITLE = "Syncopate";
const UI = "Jura";
const NBSP = "\u00a0";
const GLOW = { from: 0, to: 0.12, period: 1600, easing: "ease-in-out" };
const BEAT = { from: 0.3, to: 1, period: 1000, easing: "ease-in-out" };
const two = (n) => String(n).padStart(2, "0");
const spread = (s) => [...String(s)].map((ch) => (ch === " " ? NBSP + NBSP : ch)).join(NBSP);
const waited = (since) => {
  const s = Math.max(0, Math.floor((Date.now() - since) / 1000));
  return `WAITING ${two(Math.floor(s / 60))}:${two(s % 60)}`;
};

export default class PrometheusAlert extends View {
  init(_props, cx) {
    this.since = new Map();
    cx.timer.every(1000, (cx) => { if (this.since.size && window()?.visible !== false) cx.notify(); });
  }

  render() {
    const blocked = agents().filter((a) => a.status === "blocked");
    const now = Date.now();
    for (const a of blocked) if (!this.since.has(a.address)) this.since.set(a.address, now);
    for (const k of [...this.since.keys()]) if (!blocked.some((a) => a.address === k)) this.since.delete(k);
    if (!blocked.length) return div();
    const a = blocked[0];
    const n = blocked.length;
    const who = [a.space_name, a.pane_name ?? a.program?.name].filter(Boolean).join(" / ").toUpperCase();
    return div().relative().w(600).overflow_hidden().rounded(14).bg("#1a0716e6").border(1).border_color(C.magenta)
      .child(div().absolute().top(0).left(0).size_full().bg(C.magenta).loop("opacity", GLOW))
      .child(v_flex().relative().px(22).py(16).gap(8)
        .child(h_flex().items_center().gap(12)
          .child(div().w(12).h(12).flex_none().rounded_full().bg(C.magenta).loop("opacity", BEAT))
          .child(div().flex_1().font_family(TITLE).text_size(11).text_color(C.magenta).child(spread("MEDPOD · EMERGENCY")))
          .child(div().flex_none().font_family(UI).font_weight(300).text_size(22).text_color(C.ice)
            .child(waited(this.since.get(a.address) ?? now))))
        .child(div().truncate().font_family(UI).font_weight(300).text_size(26).text_color(C.ice).child(who))
        .child(div().font_family(UI).text_size(13).text_color(C.mist)
          .child(n > 1 ? `${n} crew need you · RESPOND goes to the first` : "Please verbally state the nature of your request."))
        .child(h_flex().justify_end()
          .child(div().id("alert-respond").h(30).px(18).flex().items_center().rounded_full().border(1)
            .border_color(C.magenta).font_family(TITLE).text_size(10.5).text_color(C.magenta).cursor_pointer()
            .hover((s) => s.bg(C.magenta).text_color(C.void))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_click(() => run("pane.focus", { pane: a.pane }))
            .child("RESPOND"))));
  }
}
