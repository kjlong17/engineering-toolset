# Civil Engineering Tools

An engineering reference for roadway design. For the inputs you enter, each tool gives design values for roadway geometry, intersections, roadside safety and stormwater from national and state criteria: the **AASHTO** Green Book and Roadside Design Guide, **FHWA** HEC-22 and the MUTCD, and **TDOT** design guidelines, access manual and standard drawings.

> Engineering reference only. It does not replace engineering judgment, a sealed design, or the approving agency's review. Local standards and the approving agency's determinations govern where they are more restrictive.
>
> Independent tool. Not affiliated with, produced by or endorsed by AASHTO, FHWA or TDOT.

## Tools

The project context bar (setting, functional class, design speed) fills each card with starting values.

| Tab | Card | Main sources |
|---|---|---|
| Alignment | Vertical curve: SSD, K, minimum length, PVC/PVT and high/low point | AASHTO GB §3.2.2, §3.4.6 |
| Alignment | Horizontal curve: minimum radius, compound ratio, curve elements, sightline offset | AASHTO GB §3.3, §3.3.12; TDOT RDG §2-101.01 |
| Alignment | Superelevation runoff and tangent runout, location relative to the PC, reverse-curve tangent | AASHTO GB §3.3.8; TDOT RDG §2-101.01 |
| Intersections | Intersection sight distance | AASHTO GB §9.5.3 |
| Intersections | Turn lane warrant and length | TDOT HSAM Vol. 3 Tables 3-11, 3-12, Fig. 3-21; AASHTO GB §9.7.2 |
| Intersections | Taper lengths and lane drop | TDOT RDG §2-601, §2-602 (Fig. 2-9, Table 2-4); TDOT HSAM Figs. 3-21, 3-22; MUTCD |
| Roadside safety | Clear zone, shielding need and length of need | TDOT S-CZ-1, S-PL-1, RDG §2-200.04 (Fig. 2-5), §2-302 (Fig. 2-7) |
| Drainage | Design frequency, allowable spread and gutter capacity | FHWA HEC-22 Table 3-1, §4.3; TDOT RDG §2-101.03 |
| Drainage | Inlet spacing on grade (curb-opening inlets) | FHWA HEC-22 §4.4, §4.5 |
| Drainage | Storm drain pipe size and velocity | FHWA HEC-22 Ch. 7; Manning |

## How it is built

- Static HTML, CSS and JavaScript. No build step, no server code, no cookies, no analytics, no external requests (enforced by a Content Security Policy).
- Each card takes design inputs and returns design values with their citations. It does not compare against a proposed design or give pass/fail results.
- `js/criteria.js` is the single registry of design values, each with its source, section and edition. Cards read values from it; to move to a new edition, update this file.
- `js/formulas.js` holds the calculations, each citing its equation source.
- `js/cards/*.js` — one file per tool: inputs, design values, SVG diagram and basis notes.
- AASHTO material is copyrighted: Green Book values are computed from the published equations and cited, not reproduced as tables. Roadside values are shown as adapted and published by TDOT.

## Run locally

Serve this folder with any static web server (for example GitHub Pages, or `python -m http.server` from this folder) and open `index.html`. Opening the file straight from disk may be blocked by the page's Content Security Policy in some browsers.

## Tests

Open `tests/formulas.test.html` through the same server. It checks the formulas against published design values (AASHTO stopping and intersection sight distance, K values, radii and superelevation runoff, TDOT tables, and Manning and HEC-22 gutter and inlet hand calculations).

## Before public release

- Verify the TDOT values transcribed from drawing sheets and not reproduced in RDG Ch. 2: S-CZ-1 Table B (Kcz) and the low-speed urban offsets, and the S-PL-1 runout lengths (especially 20, 25 and 35 mph). S-CZ-1 Table A has been checked against RDG Figure 2-5. These are listed on the About tab.
- Check the HEC-22 Table 3-1 design frequencies and spreads and the AASHTO maximum relative gradients (GB §3.3.8) against the published documents.
- Legal review of the terms-of-use text.
- Screen reader pass with NVDA/VoiceOver (automated axe checks and a keyboard pass were done for v0.3).
