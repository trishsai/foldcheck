# Foldcheck design

Foldcheck is a drafting table for responsive layouts. Two inks do all the work: **ultramarine** is the tool (controls, rulers, the active viewport) and **vermilion** is the finding (anything wrong, anywhere). Surfaces are cool paper-grey with a dot grid; dark mode is a second palette, not an inversion.

- **Mark:** a folded sheet with a measuring bracket. The fold is the name, the bracket is the check.
- **Canvas first:** the preview is the page. The header bar uses restrained glass; nothing ever covers the canvas. Rulers track the real viewport in CSS pixels, with preset breakpoints marked.
- **Device frames** change with width: phone, tablet, laptop window. Inner radius is the outer radius minus the bezel.
- **Resize:** drag the grip on the frame's right edge (1:1 with the pointer), use the presets, type a width, or use the arrow keys on the grip. Width and fit-scale are springs; reduced motion snaps.
- **Findings** are explained and shown on the canvas: select one to outline the element, dashed ghost boxes show clipped content, and an edge gutter shows how far the page overflows.
- **Scenario dock** shows a live count per scenario, computed offscreen at the current width.
- **Type:** system UI faces (SF on Apple), tight tracking on display sizes, tabular mono for every measurement.
- **Motion:** transform and opacity only, ease-out `cubic-bezier(.23,1,.32,1)`, under 300 ms. Keyboard shortcuts do not animate content. `prefers-reduced-motion` and `prefers-reduced-transparency` are honoured.

Keep the sandbox boundary (scripts and external resources stripped, CSP injected) and runtime assets local.

## Workspace surface and loading

The canvas, scenario dock and findings column share one rounded surface divided by hairlines, not three floating cards. Loading is always visible but brief: a stage progress line, a shimmering findings skeleton, a breathing status orb, and a minimum 320 ms display so states never flash. Buttons show spinner then check. All of it is transform/opacity only and collapses under `prefers-reduced-motion`.

## Verification, not generation

An AI can write responsive CSS but cannot see it break. Foldcheck's job is the measured half: real layout in a real engine, across every width and stress scenario. New features follow that line: breakpoints are read from the page, fixes can be applied and re-measured in the preview before you copy them, and the AI prompt carries numbers rather than screenshots. Advice (tap targets, tiny text, alt) is kept visually separate from layout issues so the counts stay trustworthy.
