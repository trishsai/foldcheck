<p align="center"><img src="assets/cover.svg" width="100%" alt="Foldcheck responsive layout lab"></p>

# Foldcheck

A browser-based layout stress lab for testing static HTML against difficult content and narrow viewports.

[Live demo](https://foldcheck.vercel.app) · [Source](https://github.com/trishsai/foldcheck)

<img src="assets/screenshot.png" alt="Foldcheck workspace screenshot" width="100%">

## What it does

- Preview phone, tablet and desktop widths.
- Expand text, introduce unbroken strings, switch to RTL, enlarge text or simulate missing images.
- Detect horizontal overflow and clipped content in the preview.
- Export a JSON report or a standalone Playwright overflow test of the current scenario.

## Quick start

Serve the repository with any static HTTP server.

```sh
python3 -m http.server 8000
```

Open http://localhost:8000 and choose a scenario. You can also select a local HTML file. Scripts and external resources are disabled in the sandboxed preview. Files are processed in the browser.

```sh
npm test
```

## Scope

Foldcheck is a lightweight static HTML prototype. It does not crawl live URLs or execute application JavaScript. Its checks are heuristics and do not establish accessibility compliance. Review findings manually.

## Structure

| Path | Purpose |
| --- | --- |
| `src/core.js` | Scenario transforms and layout inspection |
| `src/app.js` | Preview controls and report export |
| `assets/` | Original artwork |
| `test/` | Node test suite |

## Contributing

Open an issue with a reproducible HTML example and the scenario that exposes the problem. Run `npm test` before submitting changes.

## License

[MIT](LICENSE) © 2026 Trishanth Ghattamaneni.
