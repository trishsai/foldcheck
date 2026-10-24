<p align="center"><img src="assets/cover.svg" width="100%" alt="Foldcheck responsive layout lab"></p>

# Foldcheck

A browser-based layout stress lab. Give it a static HTML page and it shows the exact widths where the layout breaks, which element is responsible, and whether a suggested CSS fix actually works.

It is for developers and designers who ship responsive pages, including pages written or edited by AI, and want a measured answer instead of eyeballing a phone. There is no AI inside Foldcheck: the same page in the same browser gives the same result every time.

[Live demo](https://foldcheck.vercel.app) · [Source](https://github.com/trishsai/foldcheck)

<img src="assets/screenshot.png" alt="Foldcheck showing nine findings for a phone-width page full of long unbroken text" width="100%">

## What it does

- A canvas with live rulers and phone, tablet and laptop frames. Drag the frame edge, pick a preset, type a width or use arrow keys on the grip.
- Six stress scenarios (expanded text, unbroken strings, right to left, 200% text, missing images, original) with a live issue count on each, checked offscreen at the current width.
- Overflow and clipping findings that name the culprit element, explain the cause, suggest a fix, and outline it on the canvas. Copy any selector.
- Open or drag in an HTML file (up to 2 MB). Export a JSON report or a standalone Playwright overflow test.
- A width map that scans 280–1600 px and shows where your page breaks. Click or drag it to jump the viewport there.
- Rotate between portrait and landscape, "Show all" to outline every finding at once, and shareable state in the URL hash (`#w=390&s=unbroken`).
- Smooth loading states: progress line, skeleton findings and spinner-to-check feedback on every action.
- **Breakpoints from your own CSS**: Foldcheck reads the `min-width` / `max-width` media queries in your file and gives you one-click jumps to each boundary.
- **Try fixes**: applies suggested CSS inside the preview and re-measures, so you see "9 → 0 issues" before touching your code. **Copy CSS** hands you the same patch.
- **Also worth a look**: tiny text, small tap targets and images without alt, listed separately so they never muddy the layout counts.
- **Copy for AI**: a prompt containing the measured findings, the failing width range and a CSS starting point. The prompt says whether that CSS was verified in the preview (apply Try fixes first) or is untested. AI writes the layout; Foldcheck is the deterministic check that it holds at 280–1600 px in all six scenarios.
- Shortcuts: `1`–`6` scenarios, `[` `]` viewport presets, `O` open a file.

## Status

Working and deployed at https://foldcheck.vercel.app. It is a single-page static app with no dependencies and no build step. It checks one HTML file at a time. Developed and tested in a Chromium-based browser; Safari and Firefox, and touch dragging on real devices, have not been tested.

## Quick start

Serve the repository with any static HTTP server.

```sh
python3 -m http.server 8000
```

Open http://localhost:8000 and choose a scenario. You can also open a local HTML file together with its CSS files. Scripts and external resources are disabled in the sandboxed preview. Files are processed in the browser and never uploaded.

Tests use Node's built-in runner (Node 20 or newer, no install step):

```sh
npm test        # unit tests for the checks in src/core.js
npm run check   # syntax check of both modules, then the tests
```

The unit tests cover the scenario transforms' metadata, overflow and clipping detection, breakpoint parsing, the extra checks, the fix generator, the AI prompt and the Playwright export. They run against a mock DOM, so the browser-only parts (HTML sanitising in `transform`, the canvas, rulers, resizing and the sandboxed preview) are verified by hand rather than by automated tests.

## Scope

Foldcheck is a lightweight static HTML prototype. Remote images and scripts are not loaded, and the preview lists what was skipped. If a page links to a stylesheet, open that file along with it. Until then Foldcheck gives no verdict, because the layout it would measure isn't the real one. A page that builds its layout with JavaScript is measured as it looks without it. The 200% text scenario doubles px/pt `font-size` values and the root size; `font` shorthand and percentage root sizes are not scaled. It does not crawl live URLs or execute application JavaScript. Try fixes uses generic CSS and may not fully fix every page. Its checks are heuristics and do not establish accessibility compliance. Review findings manually.

## Structure

| Path | Purpose |
| --- | --- |
| `src/core.js` | Scenario transforms and HTML sanitising, layout inspection, breakpoint parsing, extra checks, fix generation, AI prompt, Playwright export |
| `src/app.js` | Canvas, rulers, spring resizing, findings panel, exports |
| `assets/` | Cover artwork and screenshot |
| `vercel.json` | Static hosting config and security headers |
| `DESIGN.md` | Visual identity and interaction principles |
| `test/` | Node test suite |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: open an issue with a reproducible HTML example and the scenario that exposes the problem, and run `npm run check` before submitting changes.

## License

[MIT](LICENSE) © 2026 Trishanth Ghattamaneni.
