// Header strip for the docked side panel (the layout's "panel" column: files, diff, Markdown), drawn
// like the terminal panes' strips so the panel reads as one more pane. props.look: "vk" (vk-pane's
// housing and keycaps) or "prometheus" (prometheus-pane's hairlines and round keys).
//   ● MARKDOWN |||||||||||||||||||||||||||||||||||  [full] [zoom] [x]
// Keys, right to left as on a terminal pane (the two split keys have no meaning here):
//   close  hides the panel (first giving back a zoomed width)
//   zoom   the panel takes the whole tab area (the terminals step aside), or goes back to the width it had
//   full   the panel takes the whole window, still docked (everything else is hidden), or back
// While this strip is shown it says so in shared "panel-head.layout" (the layout's name), and
// markdown-panel leaves its own maximize and close icons out.

import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { run, props, layout, shared, setShared, nextCommand } from "herdr";

const NAMES = { files: "FILES", changes: "DIFF", markdown: "MARKDOWN", "markdown-local": "MARKDOWN" };
const FULL = "panel-head.full";   // { [layout name]: { hidden: [node ids], px: width to go back to | null } }
const ZOOM = "panel-head.zoom";   // { [layout name]: the width to go back to }

// The chain of nodes from the root down to the node with this id.
function pathTo(node, id, path = []) {
  if (!node) return null;
  const here = [...path, node];
  if (node.id === id) return here;
  for (const child of node.children ?? []) {
    const found = pathTo(child, id, here);
    if (found) return found;
  }
  return null;
}

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

const VK = { housing: "#111315", face: "#181b1e", faceHi: "#24282c", edge: "#33383d", rib: "#0b0c0d",
  bone: "#e8e2d4", boneDim: "#a59f92", amber: "#ffa63d", red: "#ff3b2f", redDim: "#4a0f0b" };
const PM = { line: "#16323d", lineHi: "#2a6276", cyan: "#7fe9ff", ice: "#dff9ff", mist: "#8aa3ad", magenta: "#ff3fb4" };
const RIBS = 140;

export default class PanelHead extends View {
  init(_props, cx) {
    this.width = 0;
    // The keys as commands too (panel-head.full, panel-head.zoom, panel-head.close), for keys.json.
    cx.spawn(async (cx) => { for (;;) { const c = await nextCommand(); if (c === "full" || c === "zoom" || c === "close") this[c](); cx.notify(); } });
  }

  // Read afresh at every press (a command can arrive before the next render).
  // Zoomed: the terminal area ("main") is hidden and the panel has a weight instead of a width, so it
  // takes the whole tab area. (A width larger than the room doesn't work: the layout lets it run off
  // the window.) The layout's tab bar shows "main" again if the panel goes away while zoomed.
  // Full: everything beside the path from the layout's root down to the panel is hidden too (as the
  // fullscreen mod does for a terminal), so the panel has the whole window, still docked. What was
  // hidden and the width to go back to are kept per layout in shared FULL.
  state() {
    const root = layout(), panel = find(root, "panel"), name = shared("layout") ?? "";
    const fullState = (shared(FULL) ?? {})[name] ?? null;
    const kept = (shared(ZOOM) ?? {})[name] || 640;
    const zoomed = !fullState && Boolean(find(root, "main")?.hidden) && !panel?.size?.px;
    return { root, panel, name, fullState, isFull: Boolean(fullState), kept, zoomed };
  }

  zoom() {
    const { panel, name, kept, zoomed, isFull } = this.state();
    if (isFull) { this.full(); return; }
    if (zoomed) { run("layout.resize", { id: "panel", px: kept }); run("layout.show", { id: "main" }); return; }
    setShared(ZOOM, { ...(shared(ZOOM) ?? {}), [name]: Math.round(panel?.size?.px ?? 640) });
    run("layout.resize", { id: "panel", weight: 1 });
    run("layout.hide", { id: "main" });
  }

  full() {
    const { root, panel, name, fullState, kept, zoomed } = this.state();
    const all = { ...(shared(FULL) ?? {}) };
    if (fullState) {
      (fullState.hidden ?? []).forEach((id) => run("layout.show", { id }));
      run("layout.resize", { id: "panel", px: fullState.px || 640 });
      delete all[name]; setShared(FULL, all);
      return;
    }
    const path = pathTo(root, "panel");
    if (!path) return;
    const hidden = [];
    for (let i = 0; i < path.length - 1; i++) {
      for (const child of path[i].children ?? []) if (child !== path[i + 1] && child.id && !child.hidden) hidden.push(child.id);
    }
    // Zoomed already: the terminal area is hidden, and must come back with the rest.
    if (zoomed) hidden.push("main");
    hidden.forEach((id) => run("layout.hide", { id }));
    const px = panel?.size?.px ? Math.round(panel.size.px) : kept;
    run("layout.resize", { id: "panel", weight: 1 });
    all[name] = { hidden, px }; setShared(FULL, all);
  }

  close() {
    const { isFull, zoomed } = this.state();
    if (isFull) this.full(); else if (zoomed) this.zoom();
    run("layout.hide", { id: "panel" });
  }

  render() {
    const look = props()?.look === "prometheus" ? "prometheus" : "vk";
    const root = layout(), active = find(root, "panel-body")?.active ?? "";
    const name = shared("layout") ?? "";
    if (shared("panel-head.layout") !== name) setShared("panel-head.layout", name);
    const title = NAMES[active] ?? String(active).toUpperCase();
    const { zoomed, isFull } = this.state();
    const full = () => this.full(), zoom = () => this.zoom(), close = () => this.close();
    const w = this.width === 0 ? 9999 : this.width;
    const keys = Math.max(1, Math.min(3, Math.floor((w - 110) / 32)));
    const showFull = keys >= 3 || isFull, showZoom = keys >= 2 && !isFull;
    const sized = (el) => el.on_size_change((size, cx) => { if (Math.abs(size.width - this.width) > 1) { this.width = size.width; cx.notify(); } });

    if (look === "prometheus") {
      const cross = () => div().relative().w(11).h(11).flex_none()
        .child(div().absolute().left(5).top(0).w(1).h(11).bg(PM.lineHi))
        .child(div().absolute().left(0).top(5).w(11).h(1).bg(PM.lineHi));
      const btn = (id, icon, action, on = false) => div().id(id).w(20).h(20).flex_none().flex().items_center().justify_center()
        .rounded_full().border(1).border_color(on ? PM.cyan : PM.line).cursor_pointer()
        .hover((s) => s.border_color(PM.cyan))
        .on_click((_e, cx) => { cx.stop_propagation(); action(); cx.notify(); })
        .child(svg(`mods/prometheus-pane/icons/${icon}.svg`).w(12).h(12).text_color(on ? PM.cyan : PM.mist));
      return sized(h_flex().id("panel-head").size_full().px(8).gap(10).items_center().border_b(1).border_color(PM.line))
        .child(cross())
        .child(div().flex_shrink(1).min_w(0).truncate().font_family("Jura").text_size(13).text_color(PM.ice).child(title))
        .child(div().relative().flex_1().min_w(10).h(5).overflow_hidden()
          .child(div().absolute().left(0).top(2).w_full().h(1).bg(PM.line)))
        .when(showFull, (el) => el.child(btn("ph-full", "full", full, isFull)))
        .when(showZoom, (el) => el.child(btn("ph-zoom", zoomed ? "zoom-out" : "zoom", zoom, zoomed)))
        .child(btn("ph-close", "close", close))
        .child(cross());
    }

    const key = (id, icon, action, on = false, danger = false) => div().id(id).w(22).h(20).flex_none().flex().items_center().justify_center()
      .rounded(2).bg(on ? "#2b1b08" : VK.face).border(1).border_b(2).border_color(on ? "#8a5a1e" : VK.edge).cursor_pointer()
      .hover((s) => s.bg(on ? "#352210" : VK.faceHi).border_color(danger ? VK.red : on ? VK.amber : VK.boneDim))
      .on_click((_e, cx) => { cx.stop_propagation(); action(); cx.notify(); })
      .child(svg(`mods/vk-pane/icons/${icon}.svg`).w(11).h(11).text_color(on ? VK.amber : VK.boneDim));
    return sized(h_flex().id("panel-head").size_full().px(10).gap(10).items_center()
      .bg(VK.housing).border_t(1).border_color(VK.edge).border_b(1).border_color(VK.rib))
      .child(div().w(8).h(8).flex_none().rounded_full().bg(VK.faceHi))
      .child(div().flex_shrink(1).min_w(0).truncate().font_family("IBM Plex Mono").text_size(13).text_color(VK.boneDim).child(title))
      .child(h_flex().flex_1().min_w(0).h(10).overflow_hidden().items_center()
        .children(Array.from({ length: RIBS }, (_, i) => div().w(1).h(10).flex_none().mr(2).bg(i % 2 ? VK.faceHi : VK.rib))))
      .when(showFull, (el) => el.child(key("ph-full", "full", full, isFull)))
      .when(showZoom, (el) => el.child(key("ph-zoom", zoomed ? "zoom-out" : "zoom", zoom, zoomed)))
      .child(key("ph-close", "close", close, false, true));
  }
}
