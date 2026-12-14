// Procedural night backgrounds: drawBg(kind, canvas) with kind = 'city' | 'pier' | 'beach'.
// Deterministic (seeded) so every render is identical.
(function () {
const W = 1080, H = 1920;
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const lin = (ctx, y0, y1, stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
function glow(ctx, x, y, r, color, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color.replace('A', a)); g.addColorStop(1, color.replace('A', 0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function stars(ctx, R, n, yMax) {
  for (let i = 0; i < n; i++) {
    const x = R() * W, y = R() * yMax, s = R() < .08 ? 2.6 : 1.2 + R();
    ctx.fillStyle = `rgba(255,255,255,${(.25 + R() * .7) * (1 - y / yMax * .7)})`;
    ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill();
  }
}
function moon(ctx, x, y, r) {
  glow(ctx, x, y, r * 7, 'rgba(170,190,255,A)', .22);
  glow(ctx, x, y, r * 2.2, 'rgba(220,230,255,A)', .35);
  ctx.fillStyle = '#eef1ff'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(160,170,200,.25)';
  [[-.3, -.2, .22], [.25, .15, .16], [-.05, .4, .12]].forEach(([dx, dy, rr]) => { ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, rr * r, 0, 7); ctx.fill(); });
}
function reflect(ctx, srcY0, srcY1, dstY, alpha, R, stripe) {
  // mirror a band of the canvas below the waterline, then break it up with ripples
  const h = srcY1 - srcY0, tmp = document.createElement('canvas'); tmp.width = W; tmp.height = h;
  tmp.getContext('2d').drawImage(ctx.canvas, 0, srcY0, W, h, 0, 0, W, h);
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(0, dstY + h); ctx.scale(1, -1);
  for (let y = 0; y < h; y += 6) { const dx = (R() - .5) * 18; ctx.drawImage(tmp, 0, y, W, 6, dx, y, W, 6); }
  ctx.restore();
  ctx.fillStyle = stripe;
  for (let y = dstY; y < dstY + h * 1.2; y += 9 + R() * 10) ctx.fillRect(0, y, W, 2 + R() * 3);
}

function city(ctx) {
  const R = rng(7), HZ = 1320;
  ctx.fillStyle = lin(ctx, 0, HZ, [[0, '#03050f'], [.55, '#0b1238'], [.85, '#2a1c4a'], [1, '#5a2b4c']]); ctx.fillRect(0, 0, W, HZ);
  stars(ctx, R, 260, 900);
  moon(ctx, 820, 360, 54);
  const layers = [
    { base: HZ, hmin: 160, hmax: 420, col: '#161c3f', win: .18, lit: ['#8fa0d8', '#c9b98a'], wa: .35 },
    { base: HZ, hmin: 260, hmax: 700, col: '#0c1130', win: .3, lit: ['#ffd98a', '#fff1c4', '#9fc3ff'], wa: .6 },
    { base: HZ, hmin: 380, hmax: 980, col: '#05081a', win: .42, lit: ['#ffcf6b', '#fff3d1', '#ffe08a', '#8ec5ff'], wa: .95 },
  ];
  layers.forEach((L, li) => {
    let x = -40 + R() * 40;
    while (x < W + 40) {
      const w = 70 + R() * (li === 2 ? 150 : 110), h = L.hmin + R() * (L.hmax - L.hmin), top = L.base - h;
      ctx.fillStyle = L.col; ctx.fillRect(x, top, w, h);
      if (R() < .35) { ctx.fillRect(x + w * .45, top - 60 - R() * 80, 5, 140); ctx.fillStyle = 'rgba(255,60,60,.95)'; ctx.beginPath(); ctx.arc(x + w * .45 + 2.5, top - 60 - 20, 5, 0, 7); ctx.fill(); glow(ctx, x + w * .45, top - 80, 26, 'rgba(255,60,60,A)', .4); }
      const cw = li === 2 ? 14 : 10, ch = li === 2 ? 20 : 14, gx = li === 2 ? 10 : 7, gy = li === 2 ? 14 : 10;
      for (let wy = top + 18; wy < L.base - 20; wy += ch + gy)
        for (let wx = x + 10; wx < x + w - cw - 6; wx += cw + gx)
          if (R() < L.win) { ctx.globalAlpha = L.wa * (.5 + R() * .5); ctx.fillStyle = L.lit[(R() * L.lit.length) | 0]; ctx.fillRect(wx, wy, cw, ch); ctx.globalAlpha = 1; }
      x += w + 4 + R() * 26;
    }
    if (li === 0) { ctx.fillStyle = 'rgba(20,24,60,.35)'; ctx.fillRect(0, 0, W, HZ); }
  });
  glow(ctx, 540, HZ, 700, 'rgba(255,150,90,A)', .12);
  ctx.fillStyle = lin(ctx, HZ, H, [[0, '#0a0c22'], [1, '#010208']]); ctx.fillRect(0, HZ, W, H - HZ);
  reflect(ctx, HZ - 560, HZ, HZ, .45, R, 'rgba(1,2,10,.55)');
  ctx.fillStyle = lin(ctx, HZ, H, [[0, 'rgba(1,2,8,0)'], [1, 'rgba(1,2,8,.85)']]); ctx.fillRect(0, HZ, W, H - HZ);
}

function pier(ctx) {
  const R = rng(11), HZ = 1060, VX = 470;
  ctx.fillStyle = lin(ctx, 0, HZ, [[0, '#02040c'], [.6, '#0b1434'], [1, '#1e2d5c']]); ctx.fillRect(0, 0, W, HZ);
  stars(ctx, R, 240, 820);
  moon(ctx, 800, 300, 62);
  ctx.fillStyle = lin(ctx, HZ, H, [[0, '#14214a'], [.25, '#08102a'], [1, '#01030a']]); ctx.fillRect(0, HZ, W, H - HZ);
  // moonlight path on the sea
  for (let i = 0; i < 520; i++) {
    const t = R(), y = HZ + 6 + Math.pow(t, 1.6) * (H - HZ), spread = 30 + (y - HZ) * .55;
    const x = 800 + (R() - .5) * 2 * spread * (.3 + R() * .7), len = 10 + (y - HZ) * .09 * R();
    ctx.fillStyle = `rgba(210,222,255,${(.55 - t * .45) * (.4 + R() * .6)})`; ctx.fillRect(x - len / 2, y, len, 1.5 + t * 3);
  }
  // pier deck in perspective, from bottom-left to the vanishing point
  const nearL = -260, nearR = 430, farL = VX - 14, farR = VX + 14, farY = HZ + 8, nearY = H + 40;
  const at = (t, a, b) => a + (b - a) * t;           // t: 0 near, 1 far (perspective-mapped below)
  const P = s => 1 - 1 / (1 + s * 9);               // s in 0..1 -> perspective t
  // pylons
  for (let s = 0; s < 1; s += .035) {
    const t = P(s), y = at(t, nearY, farY), l = at(t, nearL, farL), r = at(t, nearR, farR), th = at(t, 26, 2), hh = at(t, 520, 12);
    ctx.fillStyle = '#05060c'; ctx.fillRect(l + (r - l) * .08, y, th, hh); ctx.fillRect(r - (r - l) * .08 - th, y, th, hh);
  }
  ctx.fillStyle = lin(ctx, farY, nearY, [[0, '#1a1520'], [1, '#2a1f22']]);
  ctx.beginPath(); ctx.moveTo(nearL, nearY); ctx.lineTo(nearR, nearY); ctx.lineTo(farR, farY); ctx.lineTo(farL, farY); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(8,6,10,.7)';
  for (let s = 0; s < 1; s += .012) { const t = P(s), y = at(t, nearY, farY); ctx.lineWidth = at(t, 3, .5); ctx.beginPath(); ctx.moveTo(at(t, nearL, farL), y); ctx.lineTo(at(t, nearR, farR), y); ctx.stroke(); }
  // railing + lamps along the right edge
  ctx.strokeStyle = '#06070d';
  const rail = t => [at(t, nearR, farR), at(t, nearY, farY) - at(t, 120, 4)];
  ctx.lineWidth = 8; ctx.beginPath(); for (let s = 0; s <= 1; s += .01) { const [x, y] = rail(P(s)); s ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
  // warm light pooled on the deck
  for (let s = .06; s < 1; s += .08) { const t = P(s); glow(ctx, at(t, (nearL + nearR) / 2, VX), at(t, nearY, farY), at(t, 380, 10), 'rgba(255,160,80,A)', .22); }
  const railL = t => [at(t, nearL, farL), at(t, nearY, farY) - at(t, 120, 4)];
  ctx.lineWidth = 8; ctx.beginPath(); for (let s = 0; s <= 1; s += .01) { const [x, y] = railL(P(s)); s ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
  for (let s = .1; s < 1; s += .08) {
    const t = P(s), y = at(t, nearY, farY), ph = at(t, 340, 10), sc = at(t, 1, .04);
    [at(t, nearR, farR), at(t, nearL, farL)].forEach((x, side) => {
      if (x < -20) return;
      ctx.fillStyle = '#05060c'; ctx.fillRect(x - 5 * sc, y - ph, 10 * sc + 1, ph);
      glow(ctx, x, y - ph, 170 * sc + 10, 'rgba(255,170,80,A)', .6);
      ctx.fillStyle = '#ffe2a8'; ctx.beginPath(); ctx.arc(x, y - ph, 11 * sc + 1.5, 0, 7); ctx.fill();
      if (side === 0) {
        ctx.fillStyle = 'rgba(255,170,80,.22)';
        for (let k = 0; k < 14; k++) { const ry = y + 10 + k * at(t, 40, 3); if (ry > H) break; ctx.fillRect(x + 10 * sc + (R() - .5) * 30 * sc, ry, at(t, 90, 6) * (.4 + R() * .6), at(t, 4, 1)); }
      }
    });
  }
  ctx.fillStyle = lin(ctx, 0, H, [[0, 'rgba(0,0,0,0)'], [.7, 'rgba(0,0,0,0)'], [1, 'rgba(1,2,8,.6)']]); ctx.fillRect(0, 0, W, H);
}

function palm(ctx, x, y, h, lean, R) {
  ctx.strokeStyle = '#020206'; ctx.fillStyle = '#020206'; ctx.lineCap = 'round';
  const tx = x + lean, ty = y - h;
  ctx.lineWidth = 34; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + lean * .2, y - h * .6, tx, ty); ctx.stroke();
  ctx.lineWidth = 22; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + lean * .2, y - h * .6, tx, ty); ctx.stroke();
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * .42 + (R() - .5) * .2, len = 260 + R() * 120;
    const ex = tx + Math.cos(a) * len, ey = ty + Math.sin(a) * len * .55 + len * .35;
    const cx = tx + Math.cos(a) * len * .5, cy = ty + Math.sin(a) * len * .5 - 60;
    ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(cx, cy, ex, ey); ctx.stroke();
    for (let k = 1; k < 16; k++) {
      const u = k / 16, px = (1 - u) * (1 - u) * tx + 2 * (1 - u) * u * cx + u * u * ex, py = (1 - u) * (1 - u) * ty + 2 * (1 - u) * u * cy + u * u * ey;
      ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + (R() - .3) * 30, py + 50 * (1 - u * .5)); ctx.stroke();
    }
  }
}

function beach(ctx) {
  const R = rng(23), HZ = 1080;
  ctx.fillStyle = lin(ctx, 0, HZ, [[0, '#04030f'], [.5, '#120f3a'], [.85, '#2b2160'], [1, '#4a3270']]); ctx.fillRect(0, 0, W, HZ);
  stars(ctx, R, 300, 950);
  for (let i = 0; i < 7; i++) { ctx.fillStyle = 'rgba(120,110,190,.06)'; ctx.beginPath(); ctx.ellipse(R() * W, 500 + R() * 450, 300 + R() * 300, 40 + R() * 40, 0, 0, 7); ctx.fill(); }
  moon(ctx, 260, 420, 46);
  // distant city lights on the horizon
  glow(ctx, 760, HZ, 520, 'rgba(255,170,110,A)', .25);
  for (let i = 0; i < 260; i++) { const x = 420 + R() * 640, y = HZ - R() * R() * 40; ctx.fillStyle = `rgba(255,${190 + R() * 60 | 0},${120 + R() * 100 | 0},${.4 + R() * .6})`; ctx.fillRect(x, y, 2 + R() * 2, 2 + R() * 3); }
  ctx.fillStyle = lin(ctx, HZ, 1460, [[0, '#18184a'], [1, '#05061a']]); ctx.fillRect(0, HZ, W, 400);
  for (let i = 0; i < 380; i++) { const y = HZ + Math.pow(R(), 1.4) * 380, x = 260 + (R() - .5) * (100 + (y - HZ) * 1.4); ctx.fillStyle = `rgba(200,210,255,${.12 + R() * .3})`; ctx.fillRect(x, y, 6 + R() * 26, 1.5); }
  // sand
  ctx.fillStyle = lin(ctx, 1440, H, [[0, '#1d1830'], [1, '#07060c']]);
  ctx.beginPath(); ctx.moveTo(0, 1470); for (let x = 0; x <= W; x += 20) ctx.lineTo(x, 1460 + Math.sin(x / 140) * 18); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
  // foam lines
  [[1300, .35], [1385, .5], [1452, .8]].forEach(([y0, a], k) => {
    ctx.strokeStyle = `rgba(225,232,255,${a})`; ctx.lineWidth = 2 + k * 1.5;
    ctx.beginPath(); for (let x = -20; x <= W + 20; x += 12) { const y = y0 + Math.sin(x / (90 + k * 30) + k) * (6 + k * 5) + (R() - .5) * 3; x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
  });
  for (let i = 0; i < 9000; i++) { ctx.fillStyle = `rgba(255,255,255,${R() * .05})`; ctx.fillRect(R() * W, 1470 + R() * 450, 2, 2); }
  palm(ctx, 40, 1980, 1050, 150, R);
  palm(ctx, 1060, 1990, 760, -120, R);
}

window.drawBg = function (kind, canvas) {
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ({ city, pier, beach })[kind](ctx);
};
})();
