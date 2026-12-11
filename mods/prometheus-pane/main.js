// Prometheus pane header: holographic glass over the terminal, Territory Studio style.
//   ┼ CLAUDE CODE  ~/dev/herdr  ●──○────○────○──  ACTIVE  (⫽)(⫾)(⛶)(⊕)(✕) ┼
//   ____________________________________________________________________   (hairline)
// Transparent, no background. Corner crosshairs (the Alien homage), a node-tree tendril, status
// word in Syncopate. Focused: cyan crosshairs, bright name, cyan underline. Blocked: magenta,
// pulsing. Click: focus the pane. Props from the app: { pane, terminal }.
// A narrow pane sheds the status word, then the folder; the buttons go last, one at a time from
// the left (split right first), and the close button never goes.

import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, home, shared } from "herdr";

const C = { void: "#03050a", deep: "#060b12", line: "#16323d", lineHi: "#2a6276",
  cyan: "#7fe9ff", cyanDim: "#3c8fa6", ice: "#dff9ff", mist: "#8aa3ad",
  yellow: "#e8d23a", yellowDim: "#6e6418", emerald: "#3cf0a0", emeraldDim: "#1d7a52",
  magenta: "#ff3fb4", magentaBg: "#2a0a1e" };
const TITLE = "Syncopate";
const UI = "Jura";
const WORD = { working: "ACTIVE", blocked: "NEEDS YOU", done: "COMPLETE", idle: "STANDBY" };
const PULSE = { from: 0.35, to: 1, period: 1400, easing: "ease-in-out" };
const ALARM = { from: 0.3, to: 1, period: 800, easing: "ease-in-out" };
const ICON = (n) => `mods/prometheus-pane/icons/${n}.svg`;

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}
// An 11x11 "+" of two 1px bars.
const cross = (color) => div().relative().w(11).h(11).flex_none()
  .child(div().absolute().left(5).top(0).w(1).h(11).bg(color))
  .child(div().absolute().left(0).top(5).w(11).h(1).bg(color));
// The tendril: a hairline with three node dots along it.
const tendril = (lit) => div().relative().flex_1().min_w(10).h(5).overflow_hidden()
  .child(div().absolute().left(0).top(2).w_full().h(1).bg(C.line))
  .child(h_flex().absolute().left(0).top(0).size_full().items_center().justify_between()
    .children([0, 1, 2].map(() => div().w(5).h(5).flex_none().rounded_full().bg(lit ? C.cyan : C.lineHi))));

export default class PrometheusPane extends View {
  init() { this.width = 0; }

  render() {
    const p = panes().find((x) => x.pane === props()?.pane);
    if (!p) return div();
    const name = p.name || ((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name || "shell";
    const st = p.status;
    const pane = p.pane;
    const lit = p.focused;
    const blocked = st === "blocked";
    // What fits (see the header comment). A button is 20 wide plus a 10 gap; 140 keeps the crosshairs and some name.
    const w = this.width === 0 ? 9999 : this.width;
    const roomy = w > 560, showFolder = w > 360;
    const btns = Math.max(1, Math.min(5, Math.floor((w - 140) / 30)));
    const full = Boolean((shared("fullscreen.state") ?? {})[shared("layout")]);
    const toggleFull = () => { run("pane.focus", { pane }); run("fullscreen.toggle"); };
    const tone = blocked ? C.magenta : st === "working" ? C.cyan : st === "done" ? C.yellow : C.cyanDim;
    const mark = blocked ? C.magenta : lit ? C.cyan : C.lineHi;
    const btn = (id, icon, command, args) => div().id(id).w(20).h(20).flex_none().flex().items_center().justify_center()
      .rounded_full().border(1).border_color(C.line).cursor_pointer()
      .hover((s) => s.border_color(C.cyan))
      .on_click((_e, cx) => { cx.stop_propagation(); if (typeof command === "function") command(); else run(command, args); })
      .child(svg(ICON(icon)).w(12).h(12).text_color(C.mist));
    return h_flex().id(`pane-head-${pane}`).size_full().px(8).gap(10).items_center()
      .border_b(1).border_color(blocked ? C.magenta : lit ? "#7fe9ff99" : "#16323d")
      .on_size_change((size, cx) => { if (Math.abs(size.width - this.width) > 1) { this.width = size.width; cx.notify(); } })
      .on_click(() => run("pane.focus", { pane }))
      .child(cross(mark))
      .child(div().flex_shrink(1).min_w(0).max_w(240).truncate().font_family(UI).text_size(13)
        .text_color(blocked ? C.magenta : lit ? C.ice : C.mist).child(name.toUpperCase()))
      .when(showFolder, (el) => el.child(div().flex_shrink(1).min_w(0).max_w(320).truncate().font_family(UI).font_weight(500).text_size(12)
        .text_color(lit ? C.cyanDim : C.lineHi).child(folder(p.cwd))))
      .child(tendril(lit))
      .when(roomy && Boolean(WORD[st]), (el) => el.child(h_flex().flex_none().gap(6).items_center()
        .when(st === "working", (e) => e.child(div().w(5).h(5).rounded_full().bg(C.cyan).loop("opacity", PULSE)))
        .child(div().font_family(TITLE).text_size(10).text_color(tone)
          .when(blocked, (e) => e.loop("opacity", ALARM)).child(WORD[st]))))
      .when(btns >= 5, (el) => el.child(btn(`pm-s-${pane}`, "split-r", "pane.split", { pane, direction: "right" })))
      .when(btns >= 4, (el) => el.child(btn(`pm-d-${pane}`, "split-d", "pane.split", { pane, direction: "down" })))
      .when(btns >= 3, (el) => el.child(btn(`pm-f-${pane}`, "full", toggleFull)))
      .when(btns >= 2, (el) => el.child(btn(`pm-z-${pane}`, p.zoomed ? "zoom-out" : "zoom", "pane.zoom", { pane })))
      .child(btn(`pm-x-${pane}`, "close", "pane.close", { pane }))
      .child(cross(mark));
  }
}
