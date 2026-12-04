'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const L = require('../src/lattice.js');

const ROOT = path.join(__dirname, '..');
const sample = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'sample', n + '.json'), 'utf8'));
const ref = () => sample('d5000');
const near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, `${a} vs ${b} (tol ${t})`);
const build = (i, stock) => { const f = L.fit(i); const w = L.wall(f, i); return { input: i, stock, fit: f, wall: w, cut: L.cutList(w, stock), folded: L.folded(f, w, i) }; };
const ids = (all) => L.checks(all).map((c) => c.id);
const demo = (...a) => spawnSync(process.execPath, [path.join(ROOT, 'demo.js'), ...a], { encoding: 'utf8' });

// Fit (7)
test('fit: reference holes and lath length', () => {
  const f = L.fit(ref());
  assert.strictEqual(f.holes, 12);
  assert.strictEqual(f.lathLengthMm, 2280);
});
test('fit: reference crossing angle', () => near(L.fit(ref()).crossAngleDeg, 97.72, 0.005));
test('fit: reference spacing', () => near(L.fit(ref()).spacingMm, 301.24, 0.005));
test('fit: height recomputed from L and half angle equals input', () => {
  [ref(), sample('d3000'), sample('d7000')].forEach((i) => {
    const f = L.fit(i);
    near(f.lathLengthMm * Math.cos(f.halfAngleRad), i.wallHeightMm, 1e-9);
  });
});
test('fit: public check L 2000 at 90 deg gives H 1414.2', () => near(L.heightFromLath(2000, 90), 1414.2, 0.05));
test('fit: public check L 2000 at 83 deg gives H 1497.9', () => near(L.heightFromLath(2000, 83), 1497.9, 0.05));
test('fit: public check d 304.8 at 90 deg gives w 431.0 mm (16.97 in)', () => {
  near(L.spacingFromPitch(304.8, 90), 431.0, 0.06);
  near(L.toUnits(L.spacingFromPitch(304.8, 90), 'in'), 16.97, 0.005);
  // the same through fit(): 2000 mm lath, 240 mm pitch, H 1414.2
  const f = L.fit({ diameterMm: 5000, wallHeightMm: 1414.2, holePitchMm: 240, endMarginMm: 40 });
  assert.strictEqual(f.lathLengthMm, 2000);
  near(f.crossAngleDeg, 90, 0.01);
});

// Wall (8)
test('wall: strip length is pi*D minus door', () => {
  near(L.wall(L.fit(ref()), ref()).stripLengthMm, 14807.96, 0.005);
});
test('wall: A(i) and B(i+k) cross at hole k of both', () => {
  const f = L.fit(ref()), i = ref(), sh = Math.sin(f.halfAngleRad);
  for (const idx of [0, 3, 7]) for (const k of [0, 5, 11]) {
    const xa = idx * f.spacingMm + (40 + k * 200) * sh;                         // A hole k
    const xb = (idx + k) * f.spacingMm + 2 * 40 * sh - (40 + k * 200) * sh;     // B hole k
    near(xa, xb, 1e-9);
  }
});
test('wall: reference full and end counts per section', () => {
  const w = L.wall(L.fit(ref()), ref());
  assert.strictEqual(w.pieces.length, 32);
  assert.strictEqual(w.pieces.filter((p) => p.full).length, 14);
  assert.strictEqual(w.pieces.filter((p) => !p.full).length, 18);
});
test('wall: reference dropped count', () => assert.strictEqual(L.wall(L.fit(ref()), ref()).droppedCount, 4));
test('wall: minPiece override changes the dropped count', () => {
  const i = Object.assign(ref(), { minPieceMm: 0 });
  const w = L.wall(L.fit(i), i);
  assert.strictEqual(w.droppedCount, 0);
  assert.strictEqual(w.pieces.length, 36);
});
test('wall: sections 1 versus 4 totals', () => {
  const i1 = Object.assign(ref(), { sections: 1 });
  const w1 = L.wall(L.fit(i1), i1);
  assert.strictEqual(w1.pieces.length, 106);
  assert.strictEqual(w1.pieces.filter((p) => p.full).length, 87);
  assert.strictEqual(w1.pieces.filter((p) => !p.full).length, 19);
  assert.strictEqual(w1.droppedCount, 4);
  const w4 = L.wall(L.fit(ref()), ref());
  assert.strictEqual(w4.pieces.length * 4, 128);
  assert.ok(w4.pieces.length * 4 > w1.pieces.length);   // each section adds its own end pieces
});
test('wall: pieces are symmetric between the two families', () => {
  const w = L.wall(L.fit(ref()), ref());
  const lens = (fam) => w.pieces.filter((p) => p.family === fam).map((p) => Math.round(p.lengthMm)).sort((a, b) => a - b);
  assert.strictEqual(w.pieces.filter((p) => p.family === 'A').length, 16);
  assert.strictEqual(lens('A').length, lens('B').length);
  const fullN = (fam) => w.pieces.filter((p) => p.family === fam && p.full).length;
  assert.strictEqual(fullN('A'), fullN('B'));
});
test('wall: no piece is longer than the lath', () => {
  [ref(), sample('d3000'), sample('d7000')].forEach((i) => {
    const f = L.fit(i), w = L.wall(f, i);
    w.pieces.forEach((p) => assert.ok(p.lengthMm <= f.lathLengthMm + 1e-9));
  });
});

// Pins (4)
test('pins: reference per section', () => assert.strictEqual(L.wall(L.fit(ref()), ref()).pinsPerSection, 144));
test('pins: reference ring total and sections 1', () => {
  assert.strictEqual(L.wall(L.fit(ref()), ref()).pinsTotal, 576);
  const i1 = Object.assign(ref(), { sections: 1 });
  assert.strictEqual(L.wall(L.fit(i1), i1).pinsPerSection, 588);
});
test('pins: dropped pieces carry no pins', () => {
  const none = Object.assign(ref(), { minPieceMm: 1e9 });
  const w = L.wall(L.fit(none), none);
  assert.strictEqual(w.pieces.length, 0);
  assert.strictEqual(w.pinsPerSection, 0);
  const all = Object.assign(ref(), { minPieceMm: 0 });
  assert.ok(L.wall(L.fit(all), all).pinsPerSection > 144);
});
test('pins: a crossing exactly on the section edge counts', () => {
  const f = L.fit(ref()), sh = Math.sin(f.halfAngleRad);
  const X = 5 * f.spacingMm + (40 + 6 * 200) * sh;      // A(5) x B(11) at hole 6
  const i = Object.assign(ref(), { sections: 1, doorWidthMm: Math.PI * 5000 - X, minPieceMm: 0 });
  const w = L.wall(f, i);
  assert.ok(w.pins.some((p) => Math.abs(p.x - X) < 1e-6 && p.k === 6));
});

// Cut list and stock (5)
test('cut list: grouped by length and sorted descending', () => {
  const a = build(ref(), {});
  const lens = a.cut.items.map((x) => x.lengthMm);
  assert.deepStrictEqual(lens, lens.slice().sort((p, q) => q - p));
  assert.strictEqual(new Set(lens).size, lens.length);
  assert.deepStrictEqual(a.cut.items[0], { lengthMm: 2280, qty: 56, kind: 'full' });
  assert.strictEqual(a.cut.items.reduce((s, x) => s + x.qty, 0), 128);
});
test('cut list: board count is deterministic', () => {
  const a = build(ref(), {}), b = build(ref(), {});
  assert.strictEqual(a.cut.stockBoards, b.cut.stockBoards);
  assert.ok(a.cut.stockBoards >= 56 + 1);
});
test('cut list: kerf takes stock', () => {
  const w = L.wall(L.fit(ref()), ref());
  const big = L.cutList(w, { kerfMm: 100 }).stockBoards;
  const small = L.cutList(w, { kerfMm: 0 }).stockBoards;
  assert.ok(big > small);
  // 2280 + 100 = 2380 leaves 60 mm; two such pieces never share a board
  assert.ok(L.cutList(w, { kerfMm: 100 }).wasteMm > L.cutList(w, { kerfMm: 0 }).wasteMm);
});
test('cut list: a piece longer than the stock fires LAT004', () => {
  const a = build(sample('bad-spacing'), {});
  assert.ok(ids(a).includes('LAT004'));
  assert.ok(a.cut.oversizeCount > 0);
  const b = build(ref(), { stockLengthMm: 2000 });
  assert.ok(ids(b).includes('LAT004'));
});
test('cut list: total length equals the sum of pieces', () => {
  const a = build(ref(), {});
  const sum = a.wall.pieces.reduce((s, p) => s + p.lengthMm, 0) * 4;
  near(a.cut.totalLengthMm, sum, 1e-6);
  near(a.cut.items.reduce((s, x) => s + x.lengthMm * x.qty, 0), sum, a.wall.pieces.length * 4 * 0.5);
  near(a.cut.wasteMm, a.cut.stockBoards * 2440 - sum, 1e-6);
});

// Folded (3)
test('folded: collapse limit alphaMin', () => near(build(ref(), {}).folded.alphaMinDeg, 11.54, 0.005));
test('folded: reference size per section', () => {
  const fd = build(ref(), {}).folded;
  assert.strictEqual(Math.round(fd.heightMm), 2268);
  assert.strictEqual(Math.round(fd.lengthMm), 752);
  assert.strictEqual(fd.depthMm, 40);
});
test('folded: more sections give a smaller folded length', () => {
  const len = (n) => build(Object.assign(ref(), { sections: n }), {}).folded.lengthMm;
  assert.ok(len(6) < len(4) && len(4) < len(2));
});

// Checks (5)
test('checks: reference fires no error or warning', () => {
  const c = L.analyze(ref(), {}).checks;
  assert.deepStrictEqual(c.filter((x) => x.severity !== 'info'), []);
  assert.deepStrictEqual(c.map((x) => x.id), ['LAT010']);
});
test('checks: LAT001 on a bad door and on bad numbers', () => {
  assert.throws(() => L.fit(sample('bad-door')), (e) => e.name === 'LatticeError' && e.id === 'LAT001');
  assert.throws(() => L.fit({ diameterMm: NaN, wallHeightMm: 1500 }), (e) => e.id === 'LAT001');
  assert.throws(() => L.fit({ wallHeightMm: 1500 }), (e) => e.id === 'LAT001');
  assert.ok(L.analyze(sample('bad-door'), {}).checks.some((c) => c.id === 'LAT001' && c.severity === 'error'));
});
test('checks: LAT003 on a wide crossing angle', () => {
  const c = ids(build(sample('bad-angle'), {}));
  assert.ok(c.includes('LAT003') && c.includes('LAT004'));
  near(L.fit(sample('bad-angle')).crossAngleDeg, 131.9, 0.05);
});
test('checks: LAT005 on a wide lath spacing', () => {
  const i = sample('bad-spacing'), f = L.fit(i);
  assert.strictEqual(f.holes, 8);
  assert.strictEqual(f.lathLengthMm, 2880);
  assert.ok(f.spacingMm > 570 && f.spacingMm < 580);
  assert.ok(ids(build(i, {})).includes('LAT005'));
});
test('checks: LAT006 and LAT007 fire on planted input only', () => {
  assert.ok(ids(build(sample('bad-pitch'), {})).includes('LAT006'));
  assert.ok(ids(build(Object.assign(ref(), { endMarginMm: 10 }), {})).includes('LAT007'));
  const r = ids(build(ref(), {}));
  assert.ok(!r.includes('LAT006') && !r.includes('LAT007'));
  assert.ok(!ids(build(ref(), {})).some((x) => ['LAT001', 'LAT003', 'LAT005'].includes(x)));
});

// Page and units (2)
test('units: 2280 mm is 89.76 in', () => {
  assert.strictEqual(L.toUnits(2280, 'in').toFixed(2), '89.76');
  assert.strictEqual(L.fmtLength(2280, 'in'), '89.76 in');
  assert.strictEqual(L.fmtLength(2280, 'mm'), '2280 mm');
  near(L.fromUnits(1, 'in'), 25.4, 0);
  assert.throws(() => L.toUnits(1, 'ft'));
});
test('page: has the disclaimer and no external URL', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(/id="disclaimer"/.test(html));
  assert.ok(html.includes('Planning aid only'));
  assert.ok(!/https?:\/\//i.test(html));
  assert.ok(!/https?:\/\//i.test(fs.readFileSync(path.join(ROOT, 'src', 'lattice.js'), 'utf8')));
  assert.ok(/<script src="src\/lattice\.js">/.test(html));
});

// Extra: SVG, demo, samples
test('svg: one section draws every piece and pin', () => {
  const w = build(ref(), {}).wall;
  const svg = L.sectionSvg(w);
  assert.strictEqual((svg.match(/<line /g) || []).length, 32);
  assert.strictEqual((svg.match(/<circle /g) || []).length, 144);
  assert.ok(!/NaN|undefined/.test(svg));
});
test('disclaimer text names the limits', () => {
  const t = L.disclaimer();
  assert.ok(/not a structural design/.test(t) && /short drilled section/.test(t));
});
test('demo: reference output and exit 0', () => {
  const r = demo('--diameter', '5000', '--height', '1500');
  assert.strictEqual(r.status, 0);
  assert.ok(r.stdout.includes('Lath: 2280 mm, 12 holes at 200 mm, crossing angle 97.7 deg, spacing 301 mm'));
  assert.ok(r.stdout.includes('Per section: 32 pieces (14 full, 18 end), 144 pins; folded 2268 x 752 x 40 mm'));
  assert.ok(r.stdout.includes('2280 mm x 56'));
  assert.ok(r.stdout.includes('Checks: none     Floor 19.63 m2'));
  assert.ok(r.stdout.includes('This is a planning aid.'));
  assert.ok(!/\d\.\d{4,}/.test(r.stdout));
});
test('demo: exit 1 on an error check, 2 on bad arguments, json parses', () => {
  assert.strictEqual(demo('--input', path.join(ROOT, 'sample', 'bad-stock.json')).status, 1);
  assert.strictEqual(demo('--input', path.join(ROOT, 'sample', 'bad-door.json')).status, 1);
  assert.strictEqual(demo('--bogus').status, 2);
  assert.strictEqual(demo('--units', 'ft').status, 2);
  assert.strictEqual(demo('--diameter', 'abc').status, 2);
  const j = demo('--json');
  assert.strictEqual(j.status, 0);
  assert.strictEqual(JSON.parse(j.stdout).fit.holes, 12);
});
test('demo: inch display', () => {
  const r = demo('--units', 'in');
  assert.strictEqual(r.status, 0);
  assert.ok(r.stdout.includes('89.76 in'));
});
test('samples: small and large inputs run without error checks', () => {
  [['d3000', 2], ['d7000', 6]].forEach(([n, s]) => {
    const i = sample(n);
    assert.strictEqual(i.sections, s);
    assert.ok(!L.analyze(i, {}).checks.some((c) => c.severity === 'error' || c.severity === 'warning'), n);
  });
});
