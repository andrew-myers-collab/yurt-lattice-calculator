// Yurt lattice wall calculator. Planning aid only. All lengths are mm.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Lattice = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MM_PER_IN = 25.4;
  var TOL = 1e-6;
  var DEG = Math.PI / 180;

  function LatticeError(id, message) {
    var e = new Error(message);
    e.name = 'LatticeError';
    e.id = id;
    return e;
  }

  function disclaimer() {
    return 'Planning aid only. This is not a structural design. Test a short drilled section ' +
      'before you drill all laths. Loads, anchors, fire, and local rules are for the builder to decide.';
  }

  // Check inputs, fill defaults, and return a clean copy.
  function normalize(input) {
    if (!input || typeof input !== 'object') throw LatticeError('LAT001', 'Input is missing.');
    var o = {
      diameterMm: input.diameterMm,
      wallHeightMm: input.wallHeightMm,
      doorWidthMm: input.doorWidthMm === undefined ? 900 : input.doorWidthMm,
      holePitchMm: input.holePitchMm === undefined ? 200 : input.holePitchMm,
      endMarginMm: input.endMarginMm === undefined ? 40 : input.endMarginMm,
      nominalAngleDeg: input.nominalAngleDeg === undefined ? 90 : input.nominalAngleDeg,
      lathWidthMm: input.lathWidthMm === undefined ? 40 : input.lathWidthMm,
      lathThickMm: input.lathThickMm === undefined ? 20 : input.lathThickMm,
      sections: input.sections === undefined ? 4 : input.sections,
      minPieceMm: input.minPieceMm === undefined ? null : input.minPieceMm
    };
    var pos = ['diameterMm', 'wallHeightMm', 'holePitchMm', 'endMarginMm', 'lathWidthMm', 'lathThickMm', 'sections'];
    pos.forEach(function (k) {
      if (typeof o[k] !== 'number' || !isFinite(o[k]) || o[k] <= 0) {
        throw LatticeError('LAT001', k + ' must be a number above 0.');
      }
    });
    if (Math.floor(o.sections) !== o.sections) throw LatticeError('LAT001', 'sections must be a whole number.');
    if (typeof o.doorWidthMm !== 'number' || !isFinite(o.doorWidthMm) || o.doorWidthMm < 0) {
      throw LatticeError('LAT001', 'doorWidthMm must be a number of 0 or more.');
    }
    if (typeof o.nominalAngleDeg !== 'number' || !isFinite(o.nominalAngleDeg) ||
        o.nominalAngleDeg <= 0 || o.nominalAngleDeg >= 180) {
      throw LatticeError('LAT001', 'nominalAngleDeg must be above 0 and below 180.');
    }
    if (o.minPieceMm !== null && (typeof o.minPieceMm !== 'number' || !isFinite(o.minPieceMm) || o.minPieceMm < 0)) {
      throw LatticeError('LAT001', 'minPieceMm must be null or a number of 0 or more.');
    }
    if (o.doorWidthMm >= Math.PI * o.diameterMm) {
      throw LatticeError('LAT001', 'The door is as wide as the wall circumference.');
    }
    if (o.minPieceMm === null) o.minPieceMm = 2 * o.holePitchMm;
    return o;
  }

  function normStock(stock) {
    stock = stock || {};
    var s = {
      stockLengthMm: stock.stockLengthMm === undefined ? 2440 : stock.stockLengthMm,
      kerfMm: stock.kerfMm === undefined ? 3 : stock.kerfMm
    };
    if (!isFinite(s.stockLengthMm) || s.stockLengthMm <= 0 || !isFinite(s.kerfMm) || s.kerfMm < 0) {
      throw LatticeError('LAT001', 'Stock length must be above 0 and kerf must be 0 or more.');
    }
    return s;
  }

  // Rules 1 and 2: fit holes per lath to the target height.
  function fit(input) {
    var o = normalize(input);
    var H = o.wallHeightMm, d = o.holePitchMm, e = o.endMarginMm;
    var Ltarget = H / Math.cos(o.nominalAngleDeg * DEG / 2);
    var m = Math.ceil((Ltarget - 2 * e) / d) + 1;
    var L = (m - 1) * d + 2 * e;
    var h = Math.acos(H / L);
    return {
      holes: m,
      lathLengthMm: L,
      crossAngleDeg: 2 * h / DEG,
      halfAngleRad: h,
      spacingMm: 2 * d * Math.sin(h),
      heightMm: H
    };
  }

  // Public cross-check helpers.
  function heightFromLath(lathMm, alphaDeg) { return lathMm * Math.cos(alphaDeg * DEG / 2); }
  function spacingFromPitch(pitchMm, alphaDeg) { return 2 * pitchMm * Math.sin(alphaDeg * DEG / 2); }

  // Rules 3 to 7: build one section.
  function wall(f, input) {
    var o = normalize(input);
    var L = f.lathLengthMm, h = f.halfAngleRad, w = f.spacingMm, m = f.holes;
    var d = o.holePitchMm, e = o.endMarginMm;
    var sh = Math.sin(h), th = Math.tan(h);
    var lean = L * sh;
    var S = Math.PI * o.diameterMm - o.doorWidthMm;
    var Ls = S / o.sections;
    var all = [];

    // Clip one lath to [0, Ls]. Return null when it only touches the range.
    function clip(family, i) {
      var xb = family === 'A' ? i * w : i * w + 2 * e * sh;
      var a = family === 'A' ? xb : xb - lean;
      var b = family === 'A' ? xb + lean : xb;
      var lo = Math.max(0, a), hi = Math.min(Ls, b);
      if (hi - lo <= TOL) return null;
      var len = (hi - lo) / sh;
      if (Math.abs(len - L) < TOL) len = L;
      var yAt = function (x) { return family === 'A' ? (x - xb) / th : (xb - x) / th; };
      return { family: family, index: i, lengthMm: len, full: Math.abs(len - L) <= 0.5,
               x0: lo, y0: yAt(lo), x1: hi, y1: yAt(hi) };
    }
    var iMin = Math.floor(-(lean + 2 * e * sh) / w) - 2, iMax = Math.ceil((Ls + lean) / w) + 2;
    for (var i = iMin; i <= iMax; i++) {
      var pa = clip('A', i), pb = clip('B', i);
      if (pa) all.push(pa);
      if (pb) all.push(pb);
    }

    var kept = [], dropped = 0;
    all.forEach(function (p) {
      if (p.lengthMm < o.minPieceMm) dropped++; else kept.push(p);
    });
    var keptA = {}, keptB = {};
    kept.forEach(function (p) { (p.family === 'A' ? keptA : keptB)[p.index] = true; });

    // Rule 6: A(i) and B(i+k) cross at hole k of both.
    var pins = [], top = 0;
    kept.forEach(function (p) {
      if (p.family !== 'A') return;
      for (var k = 0; k < m; k++) {
        var x = p.index * w + (e + k * d) * sh;
        if (x < -TOL || x > Ls + TOL || !keptB[p.index + k]) continue;
        pins.push({ x: x, y: (e + k * d) * Math.cos(h), k: k });
        if (k === m - 1) top++;
      }
    });

    return {
      stripLengthMm: S,
      sectionLengthMm: Ls,
      sections: o.sections,
      heightMm: f.heightMm,
      lathLengthMm: L,
      pieces: kept,
      droppedCount: dropped,
      pins: pins,
      pinsPerSection: pins.length,
      pinsTotal: pins.length * o.sections,
      topCrotches: top * o.sections
    };
  }

  // Rule 8: cut list and first-fit-decreasing stock purchase.
  // A board holds pieces whose length plus kerf fit in the stock length plus one kerf
  // (the last cut on a board makes no kerf).
  function cutList(wr, stock) {
    var s = normStock(stock);
    var groups = {}, lens = [], total = 0, oversize = 0;
    wr.pieces.forEach(function (p) {
      var key = Math.round(p.lengthMm);
      var g = groups[key] || (groups[key] = { lengthMm: key, qty: 0, kind: 'end' });
      g.qty += wr.sections;
      if (p.full) g.kind = 'full';
      for (var n = 0; n < wr.sections; n++) lens.push(p.lengthMm);
      total += p.lengthMm * wr.sections;
    });
    var items = Object.keys(groups).map(function (k) { return groups[k]; })
      .sort(function (a, b) { return b.lengthMm - a.lengthMm; });
    lens.sort(function (a, b) { return b - a; });
    var cap = s.stockLengthMm + s.kerfMm, boards = [];
    lens.forEach(function (len) {
      if (len > s.stockLengthMm) { oversize++; boards.push(cap); return; }
      var need = len + s.kerfMm;
      for (var b = 0; b < boards.length; b++) {
        if (boards[b] + TOL >= need) { boards[b] -= need; return; }
      }
      boards.push(cap - need);
    });
    return {
      items: items,
      stockBoards: boards.length,
      stockLengthMm: s.stockLengthMm,
      kerfMm: s.kerfMm,
      totalLengthMm: total,
      wasteMm: boards.length * s.stockLengthMm - total,
      oversizeCount: oversize
    };
  }

  // Rule 9: folded size of one section.
  function folded(f, wr, input) {
    var o = normalize(input);
    var d = o.holePitchMm;
    var n = Math.ceil(wr.sectionLengthMm / f.spacingMm);
    var r = { sectionLathPairs: n, depthMm: 2 * o.lathThickMm, alphaMinDeg: null, heightMm: null, lengthMm: null };
    if (o.lathWidthMm >= d) return r;
    var aMin = Math.asin(o.lathWidthMm / d);
    var half = aMin / 2;
    r.alphaMinDeg = aMin / DEG;
    r.heightMm = f.lathLengthMm * Math.cos(half);
    r.lengthMm = n * 2 * d * Math.sin(half) + f.lathLengthMm * Math.sin(half);
    return r;
  }

  function chk(id, severity, message) { return { id: id, severity: severity, message: message }; }

  // Checks run on {input, fit, wall, stock}. Bad input gives one LAT001 error.
  function checks(all) {
    var o, out = [];
    try { o = normalize(all.input); } catch (err) { return [chk(err.id || 'LAT001', 'error', err.message)]; }
    var s = normStock(all.stock);
    var f = all.fit, wr = all.wall;
    if (f.holes < 3) out.push(chk('LAT002', 'error', 'Only ' + f.holes + ' holes per lath; use a smaller pitch.'));
    if (f.crossAngleDeg < 60 || f.crossAngleDeg > 110) {
      out.push(chk('LAT003', 'warning', 'Crossing angle ' + f.crossAngleDeg.toFixed(1) + ' deg is outside 60 to 110 deg.'));
    }
    var longest = f.lathLengthMm;
    if (wr) wr.pieces.forEach(function (p) { if (p.lengthMm > longest) longest = p.lengthMm; });
    if (longest > s.stockLengthMm) {
      out.push(chk('LAT004', 'error', 'Lath length ' + Math.round(longest) + ' mm is longer than the ' + s.stockLengthMm + ' mm stock.'));
    }
    if (f.spacingMm < 200 || f.spacingMm > 350) {
      out.push(chk('LAT005', 'warning', 'Lath spacing ' + Math.round(f.spacingMm) + ' mm is outside the common 200 to 350 mm range.'));
    }
    if (o.lathWidthMm >= o.holePitchMm) {
      out.push(chk('LAT006', 'error', 'Lath width is not less than the hole pitch.'));
    }
    if (o.endMarginMm < o.lathWidthMm / 2) {
      out.push(chk('LAT007', 'warning', 'End margin is less than half the lath width.'));
    }
    if (wr && wr.sectionLengthMm < f.lathLengthMm * Math.sin(f.halfAngleRad)) {
      out.push(chk('LAT008', 'warning', 'A section is narrower than one lath lean.'));
    }
    if (wr && wr.droppedCount > 0) {
      out.push(chk('LAT010', 'info', wr.droppedCount + ' short pieces dropped per section.'));
    }
    return out;
  }

  // Run everything for one input. Bad input gives only the check list.
  function analyze(input, stock) {
    var r = { input: input, stock: stock || {} };
    try {
      r.fit = fit(input);
      r.wall = wall(r.fit, input);
      r.cut = cutList(r.wall, stock);
      r.folded = folded(r.fit, r.wall, input);
    } catch (err) {
      if (err.name !== 'LatticeError') throw err;
    }
    r.checks = r.fit ? checks(r) : checks({ input: input, stock: stock });
    return r;
  }

  // Rule 10 areas.
  function areas(input) {
    var o = normalize(input);
    var S = Math.PI * o.diameterMm - o.doorWidthMm;
    return { floorM2: Math.PI * o.diameterMm * o.diameterMm / 4 / 1e6, wallM2: S * o.wallHeightMm / 1e6 };
  }

  function toUnits(mm, units) {
    if (units === 'mm') return mm;
    if (units === 'in') return mm / MM_PER_IN;
    throw LatticeError('ARG', 'Units must be mm or in.');
  }
  function fromUnits(v, units) {
    if (units === 'mm') return v;
    if (units === 'in') return v * MM_PER_IN;
    throw LatticeError('ARG', 'Units must be mm or in.');
  }
  // Display text: 1 mm or 0.01 in.
  function fmtLength(mm, units) {
    return units === 'in' ? toUnits(mm, 'in').toFixed(2) + ' in' : Math.round(mm) + ' mm';
  }

  // Front view of one section, y up. Inline use only (no xmlns, no external reference).
  function sectionSvg(wr) {
    var W = wr.sectionLengthMm, H = wr.heightMm, pad = 40;
    var sc = function (n) { return +n.toFixed(2); };
    var parts = ['<svg viewBox="' + (-pad) + ' ' + (-pad) + ' ' + sc(W + 2 * pad) + ' ' + sc(H + 2 * pad) +
      '" role="img" aria-label="Front view of one lattice section">'];
    parts.push('<rect x="0" y="0" width="' + sc(W) + '" height="' + sc(H) + '" fill="none" stroke="#999" stroke-dasharray="8 8"/>');
    wr.pieces.forEach(function (p) {
      parts.push('<line x1="' + sc(p.x0) + '" y1="' + sc(H - p.y0) + '" x2="' + sc(p.x1) + '" y2="' + sc(H - p.y1) +
        '" stroke="' + (p.family === 'A' ? '#8a5a2b' : '#2b5a8a') + '" stroke-width="' + (p.full ? 10 : 6) + '"/>');
    });
    wr.pins.forEach(function (q) {
      parts.push('<circle cx="' + sc(q.x) + '" cy="' + sc(H - q.y) + '" r="8" fill="#222"/>');
    });
    parts.push('</svg>');
    return parts.join('');
  }

  return {
    LatticeError: LatticeError, fit: fit, wall: wall, cutList: cutList, folded: folded,
    checks: checks, analyze: analyze, areas: areas, sectionSvg: sectionSvg,
    toUnits: toUnits, fromUnits: fromUnits, fmtLength: fmtLength, disclaimer: disclaimer,
    heightFromLath: heightFromLath, spacingFromPitch: spacingFromPitch, normalize: normalize
  };
});
