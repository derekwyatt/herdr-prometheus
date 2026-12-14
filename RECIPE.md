# Prometheus

Herdr as the holographic decks of the *Prometheus* (2012): your spaces are the Engineers' star
map, your agents sleep in hypersleep pods, your tabs are carved stone glyph pads, and every
terminal sits under thin cyan glass over a dark star field. Thin, wide type (Syncopate, Jura),
hairlines instead of boxes, and colour only where something needs you.

![Prometheus](preview.png)

## What you see

The window has 14 px padding and 12 px gaps over a dark star-field picture
(`mods/prometheus-orrery/art/orrery.png`, `fit: cover`). The panels are glass:
`#060b12cc` with a 1 px `#16323d` border and 14 px corners.

- **Left, the ORRERY (330 px, 260–480)** (`prometheus-orrery`): the PROMETHEUS wordmark and
  "ORRERY · STAR MAP · LV-223"; the spaces as orbs on four dashed orbit rings round a cyan core,
  pollen motes drifting up; then MANIFEST, the same spaces as a list (name, tab count,
  machine), and + NEW SPACE.
- **Centre, the terminals**: each pane has a 28 px glass header (`prometheus-pane`) with corner
  crosshairs, the program name, folder, a node-tree tendril, a status word in Syncopate and
  round keys (split right, split down, full, zoom, close). Pane gap 12, radius 12, border
  `#16323d`, focus `#7fe9ff99`, terminal opacity 0.88.
- **Side panel (hidden until opened, 368 px; Markdown 640 px)**: a 28 px header strip
  (`panel-head`, "FILES" / "DIFF" / "MARKDOWN" with full, zoom and close keys) over Herdr's
  Files, Changes or the Markdown panel.
- **SKILLS panel (hidden until opened, 400 px)**: the skillsgate mod.
- **Right, HYP.SL (330 px, 240–520)** (`prometheus-hypersleep`): "HYP.SL · HYPERSLEEP · CREW",
  a clock and date (year 2093), and one pod card per agent with three drifting wave bands and a
  sweeping magnifier; a footer counts CREW, DREAMING and NEEDS YOU.
- **Bottom row (60 px)**: the touch wall (`prometheus-glyphs`): ◐ ORRERY, the tabs as stone pads
  each carved with its own glyph (one of 16, picked from the tab id), +, a dotted tendril, then
  FILES, DIFF, MD, SKILLS, TIMELINE and HYP.SL ◑ (and STACK). Beside it, usage limits
  (`usage-limits`, 1000 px, min 130).
- **Theme** `themes/Prometheus.json`: background `#04070c`, text `#cfe6ee`, accent `#7fe9ff`;
  working `#7fe9ff`, blocked `#ff3fb4`, done `#e8d23a`, idle `#3c8fa6`.

## How it behaves

- **Agent status** everywhere: working is cyan (orb halo breathes; pod says DREAM STATE, waves run;
  the tab glyph shimmers), blocked is magenta and pulsing (pod: AWAKE · NEEDS YOU), done is yellow
  (pod: REVIVED; a yellow mote on the tab), idle is dim cyan (pod: CRYO SLEEP, flat slow waves).
- **Blocked agent**: the MedPod emergency card (`prometheus-alert`) floats top centre with a
  count-up clock; RESPOND focuses that agent.
- **First show per app run**: the wake-up (`prometheus-boot`, 7 s: pollen, the orrery, the
  Weyland "HELLO."). A click or Esc skips it.
- **Orrery**: click an orb or row to show that space; right-click for the space menu; double-click
  a row to rename; drag rows to reorder. New spaces fall in from outside; closed ones fling out.
  A click on the wordmark opens the command palette.
- **Touch wall**: click a pad to show the tab, drag to reorder, double-click to rename,
  right-click for its menu, scroll to switch tabs. ORRERY and HYP.SL fold their columns away;
  STACK docks HYP.SL under the orrery. Each space remembers which side panel it had open, and at
  what width.
- **Keys** (`keys.json`): Ctrl+Shift+M Markdown, Ctrl+Shift+B orrery, Ctrl+Shift+A HYP.SL,
  Ctrl+Shift+D docking (this layout only); F11 fullscreen, Ctrl+Shift+Y previous space,
  Alt+Shift+M Timeline (global).
- **Unfocused window**: everything dims except the terminals and a shown Markdown panel
  (`focus-dim`).
- **Settings > Look** has this layout's options: which Markdown mod the panel shows, which
  palette the wordmark opens, and switches for usage limits, the SKILLS key, the TIMELINE key and
  the Claude restart pill.

## Built from

- Layout `layouts/Prometheus.json`: root column → `middle` row (`sidebar` column with `spaces`
  and a hidden `agents-docked`; `work-body` row with `main` (the tab block, header mod
  `prometheus-pane`), `panel` column (`panel-head` over the `panel-body` stack: `files`,
  `changes`, `markdown` → md-review, `markdown-local` → markdown-panel, hidden) and
  `skillsgate-panel`; `monitor` column with `agents`) → `bottom` row (`tabs`, `usage-limits`).
  Root floats: `focus-dim`, `space-swap`, `fullscreen`, `claude-restart`. `link_handlers:
  ["link-router"]`.
- Options: `markdown` (choice; its `set` shows one Markdown block and hides the other),
  `palette` (choice, read by the orrery), `usage_limits` (switch; `set` shows or hides the
  block), `skillsgate`, `timeline` (switches read by the touch wall), `claude_restart` (switch
  read by claude-restart).
- Own mods: prometheus-orrery (fonts Syncopate and Jura, the background art), prometheus-hypersleep,
  prometheus-glyphs (16 glyph SVGs, `tabdrag.js`), prometheus-pane, prometheus-alert,
  prometheus-boot, panel-head (`props.look: "prometheus"`), focus-dim, fullscreen, space-swap,
  claude-restart, timeline-toggle, link-router.
- Other people's mods, shipped unchanged except where NOTICE.md says: md-review,
  over9k-prompts (the Timeline), usage-limits, skillsgate.
- Herdr's own mods it uses: files and changes (side panel), menu (space right-click), new-menu
  (the touch wall's +). The touch wall's tab behaviour is copied from Herdr's tabs mod.
- `herdr` functions: `spaces`, `agents`, `panes`, `focused`, `layout`, `layoutOptions`, `run`,
  `openOverlay`, `shared`/`setShared`, `window`, `nextCommand`. Commands: `layout.select`,
  `layout.show`, `layout.hide`, `layout.resize`, `layout.toggle`, `mod.open`, `app.palette`,
  `pane.split`, `pane.close`.
- Programs: claude-restart runs `sh` and `hc` (its `helper.sh`) to find out-of-date Claude Code
  sessions; link-router runs `sh` and the system opener; usage-limits, over9k-prompts and
  md-review run their own helper scripts (see their folders).

## Watch out

- Questions (the `questions` mod, its own project: herdr-questions): the QUESTIONS key after the Timeline key
  toggles its window (`mod.open {name: "questions"}`, also Ctrl+Shift+Q), lights while shared
  `questions.shown` is true and shows the count from shared `questions.open`. A root float `questions`
  with `props.host` draws nothing and keeps that count current while the window is closed. The window
  takes this layout's look from the mod's own `LOOKS` table. The `questions` option (a switch) hides the
  key and stops the host; the float names the mod, so switch it off, never remove it. It runs `sh` and
  `python3`. Nothing is captured until the person presses Set up in the window, which adds a Stop hook
  to Claude Code's `settings.json`; its auto-answer switch, off at first, makes one Haiku call per turn.
- A floating block whose mod is missing shows an error box, so `claude-restart` is not optional
  as a mod. Switch it off with the `claude_restart` option instead.
- A block whose mod is missing is fine only while it's hidden. That's why the two Markdown blocks
  are swapped by an option's `set`, and why `usage-limits` starts hidden and the option shows it.
- The SKILLS and TIMELINE keys can't tell that their mod is gone: if you delete skillsgate or the
  Timeline mods, switch their keys off in Settings > Look.
- usage-limits here is the upstream one, so it draws its own look, not this layout's
  (`props.look` is ignored).
- Install mod folders whole: a mod folder Herdr sees before its `mod.json` gets docked into the
  shown layout (`tools/install.sh` stages them beside the home and moves each in whole).
- The window decides `terminal_padding` and `terminal_opacity`; overlay layouts ignore their own.
- On Windows with WSL, `appHome()` is a Windows path: the mods that run scripts convert it to
  `/mnt/c/...` (see claude-restart and link-router).

## Done when

- `herdr-app check` passes for every folder in `mods/`.
- Switching to Prometheus shows the orrery, the terminals with glass headers, HYP.SL, and the touch
  wall with usage limits, and `herdr-app status` lists no errors.
- MD (or Ctrl+Shift+M) opens the side panel at 640 px with md-review under a MARKDOWN header; the
  key again closes it.
- With the usage-limits mod deleted, the layout still loads with no errors and the bottom-right
  block stays hidden; with the `markdown` option on `markdown-panel` and md-review deleted, MD opens
  markdown-panel instead.
- With the window unfocused, the terminals and the open Markdown panel stay lit and the rest dims.
- A blocked agent shows the MedPod card; RESPOND focuses it.
