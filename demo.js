#!/usr/bin/env node
// CLI demo. Exit 0 when no error check fires, 1 when one does, 2 on bad arguments.
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./src/lattice.js');

function usage(msg) {
  console.error(msg);
  console.error('Usage: node demo.js [--diameter MM] [--height MM] [--sections N] [--units mm|in] [--input FILE] [--json]');
  process.exit(2);
}

function parseArgs(argv) {
  const a = { diameter: 5000, height: 1500, sections: 4, units: 'mm', json: false, input: null };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--json') { a.json = true; continue; }
    if (!['--diameter', '--height', '--sections', '--units', '--input'].includes(k)) usage('Unknown argument: ' + k);
    const v = argv[++i];
    if (v === undefined) usage('Missing value for ' + k);
    if (k === '--units') {
      if (v !== 'mm' && v !== 'in') usage('--units must be mm or in');
      a.units = v;
    } else if (k === '--input') {
      a.input = v;
    } else {
      const n = Number(v);
      if (v.trim() === '' || !isFinite(n)) usage('Bad number for ' + k + ': ' + v);
      a[k.slice(2)] = n;
    }
  }
  return a;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  let input = { diameterMm: args.diameter, wallHeightMm: args.height, sections: args.sections };
  let stock = {};
  if (args.input) {
    let raw;
    try { raw = JSON.parse(fs.readFileSync(path.resolve(args.input), 'utf8')); }
    catch (e) { usage('Cannot read input file: ' + e.message); }
    stock = raw.stock || {};
    input = Object.assign({}, raw);
    delete input.stock;
  }
  const r = L.analyze(input, stock);
  const hasError = r.checks.some((c) => c.severity === 'error');

  if (args.json) {
    console.log(JSON.stringify({ fit: r.fit, wall: Object.assign({}, r.wall, { pins: undefined }),
      cut: r.cut, folded: r.folded, areas: r.fit ? L.areas(input) : null, checks: r.checks,
      disclaimer: L.disclaimer() }, null, 2));
    process.exit(hasError ? 1 : 0);
  }

  const u = args.units;
  const f = (mm) => L.fmtLength(mm, u);
  const out = [];
  if (r.fit) {
    const o = L.normalize(input);
    out.push(`Lattice wall: diameter ${f(o.diameterMm)}, wall height ${f(o.wallHeightMm)}, door ${f(o.doorWidthMm)}, ${o.sections} sections`);
    out.push(`Lath: ${f(r.fit.lathLengthMm)}, ${r.fit.holes} holes at ${f(o.holePitchMm)}, crossing angle ${r.fit.crossAngleDeg.toFixed(1)} deg, spacing ${f(r.fit.spacingMm)}`);
    const full = r.wall.pieces.filter((p) => p.full).length;
    const fd = r.folded;
    const fs3 = fd.heightMm === null ? 'n/a' :
      `${f(fd.heightMm)} x ${f(fd.lengthMm)} x ${f(fd.depthMm)}`.replace(/ (mm|in)( x )/g, '$2');
    out.push(`Per section: ${r.wall.pieces.length} pieces (${full} full, ${r.wall.pieces.length - full} end), ${r.wall.pinsPerSection} pins; folded ${fs3}`);
    out.push('Cut list (all sections):');
    r.cut.items.forEach((it) => out.push(`  ${f(it.lengthMm)} x ${it.qty} (${it.kind})`));
    out.push(`Stock: ${r.cut.stockBoards} boards of ${f(r.cut.stockLengthMm)}`);
  }
  const shown = r.checks.filter((c) => c.severity !== 'info');
  out.push('Checks: ' + (shown.length ? '' : 'none') + (r.fit ? `     Floor ${L.areas(input).floorM2.toFixed(2)} m2` : ''));
  shown.forEach((c) => out.push(`  ${c.id} ${c.severity}: ${c.message}`));
  r.checks.filter((c) => c.severity === 'info').forEach((c) => out.push(`Info ${c.id}: ${c.message}`));
  if (r.wall) out.push(`Info: ${r.wall.topCrotches} top V-crotches in the ring (roof planning only).`);
  out.push('This is a planning aid. Test a short section before you drill all laths.');
  console.log(out.join('\n'));
  process.exit(hasError ? 1 : 0);
}

main();
