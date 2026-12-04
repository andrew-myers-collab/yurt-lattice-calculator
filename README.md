# yurt-lattice-calculator

[![ci](https://github.com/andrew-myers-collab/yurt-lattice-calculator/actions/workflows/ci.yml/badge.svg)](https://github.com/andrew-myers-collab/yurt-lattice-calculator/actions/workflows/ci.yml)

> **Planning aid only.** This is not a structural design. Test a short drilled section before you drill all laths. Loads, anchors, fire, and local rules are for the builder to decide.

## Problem

People who build a portable lattice-wall shelter (yurt or ger) work out the lattice wall by trial sections, and errors in hole pitch or lath length show up only after the wood is drilled. This page takes the floor diameter, wall height, door width, and hole pitch, and computes the lath length, crossing angle, lath count, cut list, pin count, and folded size of each wall section.

## Quick start

```
node demo.js --diameter 5000 --height 1500     # CLI demo
node --test                                     # 40 tests, no dependencies
```

Open `index.html` from disk for the page (inputs, mm/in toggle, checks, cut list, SVG of one section, Print button). Node 20 or 22. Extra demo options: `--sections N`, `--units mm|in`, `--json`, `--input FILE` (a sample JSON; an optional `"stock"` key sets stock length and kerf). Exit code: 0 no error check, 1 an error check fired, 2 bad arguments.

## Sample output

```
Lattice wall: diameter 5000 mm, wall height 1500 mm, door 900 mm, 4 sections
Lath: 2280 mm, 12 holes at 200 mm, crossing angle 97.7 deg, spacing 301 mm
Per section: 32 pieces (14 full, 18 end), 144 pins; folded 2268 x 752 x 40 mm
Cut list (all sections):
  2280 mm x 56 (full)
  2116 mm x 4 (end)
  2080 mm x 4 (end)
  1916 mm x 4 (end)
  1880 mm x 4 (end)
  1716 mm x 4 (end)
  1680 mm x 4 (end)
  1516 mm x 4 (end)
  1480 mm x 4 (end)
  1316 mm x 4 (end)
  1280 mm x 4 (end)
  1116 mm x 4 (end)
  1080 mm x 4 (end)
  916 mm x 4 (end)
  880 mm x 4 (end)
  716 mm x 4 (end)
  680 mm x 4 (end)
  516 mm x 4 (end)
  480 mm x 4 (end)
Stock: 96 boards of 2440 mm
Checks: none     Floor 19.63 m2
Info LAT010: 4 short pieces dropped per section.
Info: 40 top V-crotches in the ring (roof planning only).
This is a planning aid. Test a short section before you drill all laths.
```

## Geometry

```
   top crossing        L  = lath length = (m-1)*d + 2e
      \   /            d  = hole pitch,  e = end margin
       \ /             a  = crossing angle (diamond angle, opens up)
   h /\ x /\           h  = a/2 = lean of each lath from vertical
    /  \ /  \          w  = 2*d*sin(h) = distance between parallel laths
   /    x    \         H  = L*cos(h) = wall height
   <--- w --->
```

Two families of straight laths (A leans right, B leans left) are pinned at holes on one pitch. A(i) and B(i+k) cross at hole k of both.

## Formulas (all lengths in mm)

| Item | Formula |
|---|---|
| Target lath | `Ltarget = H / cos(nominalAngle/2)` |
| Holes per lath | `m = ceil((Ltarget - 2e) / d) + 1` |
| Lath length | `L = (m-1)*d + 2e` |
| Half angle | `h = acos(H / L)`; crossing angle `alpha = 2h` |
| Lath spacing | `w = 2*d*sin(h)` |
| Strip | `S = pi*D - door`; section `Ls = S / sections` |
| Family A lath i | bottom `x = i*w`, top `x + L*sin(h)` |
| Family B lath i | bottom `x = i*w + 2e*sin(h)`, top `x - L*sin(h)` |
| Piece length | clipped x width `/ sin(h)` |
| Pin | A(i) x B(i+k) at `x = i*w + (e + k*d)*sin(h)`, inside `[0, Ls]` |
| Collapse angle | `alphaMin = asin(lathWidth / d)` |
| Folded section | height `L*cos(alphaMin/2)`; length `n*2d*sin(alphaMin/2) + L*sin(alphaMin/2)`, `n = ceil(Ls/w)`; depth `2*lathThick` |
| Areas | floor `pi*D^2/4`; wall `S*H` |

## Checks

| ID | Level | Fires when |
|---|---|---|
| LAT001 | error | A size is not a number above 0, sections is not a whole number, or door >= pi*D |
| LAT002 | error | fewer than 3 holes per lath |
| LAT003 | warning | crossing angle outside 60 to 110 deg |
| LAT004 | error | lath or any piece longer than the stock |
| LAT005 | warning | lath spacing outside 200 to 350 mm (common builder guidance) |
| LAT006 | error | lath width >= hole pitch |
| LAT007 | warning | end margin < lath width / 2 |
| LAT008 | warning | section shorter than one lath lean |
| LAT010 | info | short pieces dropped (shorter than `minPieceMm`, default 2 x pitch) |

## Design notes

- Fit rule: the hole count rounds up so the lath is never shorter than the target. The angle is then solved to hit the wall height exactly, so the crossing angle can differ from the nominal angle.
- B offset: family B starts `2e*sin(h)` to the right so that A(i) and B(i+k) cross at hole k of both laths.
- Clipping: each section is cut on its own with vertical end cuts. Laths are clipped at the section edges, and pieces shorter than `minPieceMm` are dropped and counted.
- Stock: first-fit-decreasing. A board holds pieces whose length plus kerf fit in the stock length plus one kerf (the last cut on a board makes no kerf).
- Folded size is an estimate. It ignores pin heads.
- Values stay full precision in the code. Rounding happens only at display: 1 mm, 0.01 in, 0.1 deg, 0.01 m2.
- The SVG has no `xmlns` attribute, so it works only inline in HTML, as the page uses it.
- Tests cross-check the formulas with three numbers from public yurt-builder notes: a 2 m lath gives about 142 cm at 90 deg and about 150 cm at 83 deg, and 12 in hole centers in a square pattern give 16.97 in between lath centers. No public standard covers a yurt lattice wall; the formulas are plane geometry.

## Limits

Straight laths only. No roof or crown (only the count of top V-crotches is shown as info). No cover, door frame, strength, wind, snow, rain, tension band, wood grade, price, or building code. Pin heads are ignored. No network call.

All data is synthetic.

## License

MIT, Andrew Myers, 2026.
