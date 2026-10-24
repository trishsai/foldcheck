# Contributing

Foldcheck is a small static app: plain JavaScript modules, no dependencies and no build step.

## Run it

```sh
python3 -m http.server 8000   # then open http://localhost:8000
npm run check                 # syntax check + tests, same as CI
```

Browsers cache modules aggressively while developing. If a change does not appear, hard reload or add `?v=2` to the URL.

## Reporting a problem

Open an issue with a minimal HTML file that reproduces it, the width, and the scenario (`1`–`6`). Say what you expected and what Foldcheck reported.

## Changing code

- Keep it dependency-free and keep the sandbox intact: scripts and external resources stay stripped, and the preview iframe stays `sandbox="allow-same-origin"`.
- Logic belongs in `src/core.js` with a test in `test/core.test.js`. UI code lives in `src/app.js` and `style.css`; follow the tokens and motion rules in `DESIGN.md` and respect `prefers-reduced-motion`.
- Check the UI at phone and desktop widths in light and dark before opening a pull request.
- Findings are measurements and rules of thumb, not an accessibility audit. Please do not word new checks as compliance claims.

By contributing you agree your work is released under the MIT license.
