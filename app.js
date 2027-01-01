/* Coastal Green Landscaping — scroll-mowed logo intro + interactions */
(function () {
  'use strict';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var nav = document.getElementById('nav');
  var intro = document.getElementById('intro');
  var canvas = document.getElementById('lawn');
  var yr = document.getElementById('yr');
  if (yr) yr.textContent = new Date().getFullYear();

  /* ---------- helpers ---------- */
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { return t * t * (3 - 2 * t); }

  /* ---------- intro ---------- */
  var ctx = null;
  try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }
  if (!ctx) { document.documentElement.classList.add('no-canvas'); }

  var W = 0, H = 0, DPR = 1;
  var tall = null, cutA = null, cutB = null, logoLayer = null, logoImg = null, logoReady = false;
  var geo = null;
  var progress = 0, target = 0, raf = 0, lastT = 0;
  var mowerSprite = null, mowerScale = 1;

  function makeCanvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

  // Tall, unmowed grass seen from above
  function paintTall(c, w, h) {
    var g = c.getContext('2d');
    var rnd = mulberry32(7);
    var base = g.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#2c5a1f'); base.addColorStop(1, '#234a19');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    // soft mottling
    for (var i = 0; i < (w * h) / 900; i++) {
      var x = rnd() * w, y = rnd() * h, r = 18 + rnd() * 60;
      var grd = g.createRadialGradient(x, y, 0, x, y, r);
      var light = rnd() > 0.5;
      grd.addColorStop(0, light ? 'rgba(96,150,52,.22)' : 'rgba(10,30,8,.28)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // clumps of taller blades radiating from tuft centers
    var tufts = Math.round((w * h) / 260);
    g.lineCap = 'round';
    for (var t = 0; t < tufts; t++) {
      var cx = rnd() * w, cy = rnd() * h;
      var n = 7 + Math.floor(rnd() * 7);
      var shade = rnd();
      for (var b = 0; b < n; b++) {
        var ang = rnd() * Math.PI * 2;
        var len = 5 + rnd() * 11;
        var ex = cx + Math.cos(ang) * len, ey = cy + Math.sin(ang) * len * 0.8;
        g.strokeStyle = shade > 0.55 ? 'rgba(118,176,62,' + (0.35 + rnd() * 0.35) + ')' : (shade > 0.25 ? 'rgba(58,112,34,' + (0.45 + rnd() * 0.3) + ')' : 'rgba(20,52,14,' + (0.4 + rnd() * 0.3) + ')');
        g.lineWidth = 0.9 + rnd() * 1.1;
        g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + Math.cos(ang + 0.4) * len * 0.5, cy + Math.sin(ang + 0.4) * len * 0.5, ex, ey); g.stroke();
      }
    }
    // fine noise blades
    var blades = Math.round((w * h) / 38);
    for (var k = 0; k < blades; k++) {
      var bx = rnd() * w, by = rnd() * h, a2 = rnd() * Math.PI * 2, l2 = 2 + rnd() * 5;
      g.strokeStyle = rnd() > 0.5 ? 'rgba(140,190,80,.22)' : 'rgba(12,34,9,.25)';
      g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a2) * l2, by + Math.sin(a2) * l2); g.stroke();
    }
    // vignette
    var vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.38)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
  }

  // Freshly cut grass; dir = +1 blades lean right (mowed left->right), -1 lean left
  function paintCut(c, w, h, dir, rowH) {
    var g = c.getContext('2d');
    var rnd = mulberry32(dir > 0 ? 21 : 22);
    g.fillStyle = dir > 0 ? '#4f9a2f' : '#3f8426';
    g.fillRect(0, 0, w, h);
    // subtle lengthwise tonal variation
    for (var i = 0; i < (w * h) / 1400; i++) {
      var x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 70;
      var grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, rnd() > 0.5 ? 'rgba(170,225,95,.12)' : 'rgba(20,60,12,.14)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // short blades lying in the direction of travel
    var n = Math.round((w * h) / 26);
    g.lineCap = 'round';
    for (var k = 0; k < n; k++) {
      var bx = rnd() * w, by = rnd() * h, len = 3 + rnd() * 6;
      var tilt = (rnd() - 0.5) * 0.5;
      g.strokeStyle = rnd() > 0.45 ? 'rgba(190,235,120,' + (0.12 + rnd() * 0.2) + ')' : 'rgba(24,70,14,' + (0.12 + rnd() * 0.2) + ')';
      g.lineWidth = 0.8 + rnd() * 0.6;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + dir * len, by + tilt * len); g.stroke();
    }
    // fine striping sheen
    var sheen = g.createLinearGradient(0, 0, 0, h);
    sheen.addColorStop(0, 'rgba(255,255,255,.05)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(0,0,0,.08)');
    g.fillStyle = sheen; g.fillRect(0, 0, w, h);
  }

  function buildMowerSprite(scale) {
    var s = scale;
    var pad = 26;
    var wU = 200, hU = 110;
    var c = makeCanvas((wU + pad * 2) * s * DPR, (hU + pad * 2) * s * DPR);
    var g = c.getContext('2d');
    g.scale(s * DPR, s * DPR);
    g.translate(pad + 124, pad + hU / 2); // deck center; person behind at -x

    // ground shadow
    g.save();
    g.fillStyle = 'rgba(0,0,0,.28)';
    g.beginPath(); g.ellipse(-40, 8, 92, 40, 0, 0, Math.PI * 2); g.fill();
    g.restore();

    // ---- person from above, walking behind ----
    g.save(); g.translate(-92, 0);
    // boots
    g.fillStyle = '#2b2118';
    roundRect(g, -24, -15, 18, 10, 5); g.fill();
    roundRect(g, -14, 6, 18, 10, 5); g.fill();
    // legs (khaki)
    g.fillStyle = '#8a7550';
    roundRect(g, -18, -14, 14, 8, 4); g.fill();
    roundRect(g, -10, 7, 14, 8, 4); g.fill();
    // arms to handles
    g.strokeStyle = '#22392b'; g.lineWidth = 8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-2, -16); g.quadraticCurveTo(22, -22, 46, -21); g.stroke();
    g.beginPath(); g.moveTo(-2, 16); g.quadraticCurveTo(22, 22, 46, 21); g.stroke();
    // shoulders / torso: dark green shirt
    g.fillStyle = '#1b3024';
    g.beginPath(); g.ellipse(-3, 0, 16, 22, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2a4a36';
    g.beginPath(); g.ellipse(-5, 0, 11, 16, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8fd14f'; g.beginPath(); g.arc(-8, 0, 3.6, 0, Math.PI * 2); g.fill();
    // neck
    g.fillStyle = '#c9946a'; g.beginPath(); g.arc(6, 0, 4, 0, Math.PI * 2); g.fill();
    // head
    g.fillStyle = '#e0b088'; g.beginPath(); g.arc(4, 0, 9.5, 0, Math.PI * 2); g.fill();
    // cap
    g.fillStyle = '#20241f'; g.beginPath(); g.ellipse(1, 0, 9, 9.2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2c322c'; roundRect(g, 7, -6, 8, 12, 3.5); g.fill();
    g.fillStyle = '#8fd14f'; g.beginPath(); g.arc(0, 0, 2, 0, Math.PI * 2); g.fill();
    // hands
    g.fillStyle = '#e0b088';
    g.beginPath(); g.arc(46, -21, 4.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(46, 21, 4.2, 0, Math.PI * 2); g.fill();
    g.restore();

    // ---- handles ----
    g.strokeStyle = '#c5cace'; g.lineWidth = 3.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-46, -21); g.lineTo(-18, -15); g.stroke();
    g.beginPath(); g.moveTo(-46, 21); g.lineTo(-18, 15); g.stroke();
    g.strokeStyle = '#151515'; g.lineWidth = 5.5;
    g.beginPath(); g.moveTo(-50, -21.6); g.lineTo(-41, -20.4); g.stroke();
    g.beginPath(); g.moveTo(-50, 21.6); g.lineTo(-41, 20.4); g.stroke();

    // ---- wheels ----
    g.fillStyle = '#121212';
    [[-25, -37], [-25, 29], [21, -37], [21, 29]].forEach(function (p) { roundRect(g, p[0], p[1], 16, 8, 3); g.fill(); });
    g.fillStyle = '#555b5e';
    [[-17, -33], [-17, 33], [29, -33], [29, 33]].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], 1.9, 0, Math.PI * 2); g.fill(); });

    // ---- deck ----
    g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 10; g.shadowOffsetX = 3; g.shadowOffsetY = 5;
    var dg = g.createLinearGradient(0, -30, 0, 30);
    dg.addColorStop(0, '#ff9436'); dg.addColorStop(0.5, '#f26a12'); dg.addColorStop(1, '#c44c06');
    g.fillStyle = dg; roundRect(g, -32, -30, 68, 60, 15); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(90,30,0,.55)'; g.lineWidth = 1.5; roundRect(g, -32, -30, 68, 60, 15); g.stroke();
    g.strokeStyle = 'rgba(255,210,160,.35)'; g.lineWidth = 1.2;
    for (var r = -18; r <= 18; r += 9) { g.beginPath(); g.moveTo(-24, r); g.lineTo(27, r); g.stroke(); }
    // engine
    g.fillStyle = '#1d1f21'; roundRect(g, -14, -15, 28, 30, 6); g.fill();
    g.fillStyle = '#2c2f32'; roundRect(g, -10, -11, 20, 22, 4); g.fill();
    g.strokeStyle = '#0d0e0f'; g.lineWidth = 1;
    for (var e = -8; e <= 8; e += 4) { g.beginPath(); g.moveTo(-8, e); g.lineTo(8, e); g.stroke(); }
    g.fillStyle = '#c9ced1'; g.beginPath(); g.arc(0, 0, 3.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1b1b1b'; roundRect(g, 30, -10, 7, 20, 2); g.fill();

    c.anchorX = (pad + 124) * s; c.anchorY = (pad + hU / 2) * s;
    c.cssW = (wU + pad * 2) * s; c.cssH = (hU + pad * 2) * s;
    return c;
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  function mowerScaleGuess(rowH) { return clamp(rowH / 50, 0.62, 1.25); }

  function layout() {
    var rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width)); H = Math.max(1, Math.round(rect.height));
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    var portrait = H > W * 1.05;
    var rows = portrait ? 12 : 9;
    var topInset = portrait ? 160 : 76;
    var rowH = (H - topInset) / rows;
    // logo box
    var aspect = logoReady ? logoImg.naturalWidth / logoImg.naturalHeight : 764 / 969;
    var navH = 68;
    var topBand = portrait ? navH + 84 : navH + 62;
    var botBand = portrait ? 160 : 136;
    var avail = H - topBand - botBand;
    var lh = portrait ? Math.min(avail * 0.94, (W * 0.86) / aspect) : Math.min(avail * 0.94, (W * 0.46) / aspect);
    var lw = lh * aspect;
    var lx = (W - lw) / 2, ly = topBand + (avail - lh) / 2;
    geo = { topInset: topInset, rows: rows, rowH: rowH, lx: lx, ly: ly, lw: lw, lh: lh, turn: Math.max(40, rowH * 1.1), mExt: 118 * mowerScaleGuess(rowH), mFront: 36 * mowerScaleGuess(rowH) };

    tall = makeCanvas(W * DPR, H * DPR); paintTall(tall, W * DPR, H * DPR);
    cutA = makeCanvas(W * DPR, H * DPR); paintCut(cutA, W * DPR, H * DPR, 1, rowH);
    cutB = makeCanvas(W * DPR, H * DPR); paintCut(cutB, W * DPR, H * DPR, -1, rowH);

    // logo layer: white rounded card with the real logo, soft shadow, sitting on the lawn
    logoLayer = makeCanvas(W * DPR, H * DPR);
    if (logoReady) {
      var lg = logoLayer.getContext('2d');
      lg.scale(DPR, DPR);
      var padX = lw * 0.07, padY = lw * 0.06;
      lg.save();
      lg.shadowColor = 'rgba(0,0,0,.38)'; lg.shadowBlur = 28; lg.shadowOffsetY = 10;
      lg.fillStyle = '#fbfcf8';
      roundRect(lg, lx - padX, ly - padY, lw + padX * 2, lh + padY * 2, Math.min(36, lw * 0.08)); lg.fill();
      lg.restore();
      lg.drawImage(logoImg, lx, ly, lw, lh);
    }
    mowerScale = clamp(rowH / 50, 0.62, 1.25);
    mowerSprite = buildMowerSprite(mowerScale);
  }

  // Path: serpentine rows. Returns position + heading + list of cut segments per row.
  function pathState(p) {
    var rows = geo.rows, rowH = geo.rowH, turn = geo.turn;
    var rowLen = W + geo.turn * 2;
    var turnLen = rowH;
    var total = rows * rowLen + (rows - 1) * turnLen;
    var d = clamp(p, 0, 1) * total;
    var cuts = []; // {row, x0, x1, dir}
    var pos = { x: -turn, y: rowH / 2, ang: 0, row: 0 };
    for (var i = 0; i < rows; i++) {
      var dir = i % 2 === 0 ? 1 : -1;
      var y = geo.topInset + rowH * (i + 0.5);
      var startX, endX;
      if (i === 0) startX = geo.mExt * 1.45; else startX = dir > 0 ? -geo.mExt - 10 : W + geo.mExt + 10;
      if (i === rows - 1) endX = dir > 0 ? W - geo.mFront * 0.9 : geo.mFront * 0.9; else endX = dir > 0 ? W + geo.mExt + 10 : -geo.mExt - 10;
      if (d <= rowLen || i === rows - 1) {
        var f = clamp(d / rowLen, 0, 1);
        var x = lerp(startX, endX, f);
        cuts.push({ row: i, dir: dir, x: x, done: f >= 1, startX: startX });
        pos = { x: x, y: y, ang: dir > 0 ? 0 : Math.PI, row: i, dir: dir };
        if (d < rowLen) break;
        d -= rowLen;
        // turning segment
        if (d <= turnLen) {
          var tf = clamp(d / turnLen, 0, 1);
          var e = smooth(tf);
          var cx = dir > 0 ? W + geo.turn * 0.6 : -geo.turn * 0.6;
          var ny = lerp(y, y + rowH, e);
          var bulge = Math.sin(tf * Math.PI) * turn * 0.55 * dir;
          var ang = dir > 0 ? lerp(0, Math.PI, e) : lerp(Math.PI, Math.PI * 2, e);
          pos = { x: cx + bulge, y: ny, ang: ang, row: i, dir: dir, turning: true };
          break;
        }
        d -= turnLen;
      } else {
        cuts.push({ row: i, dir: dir, x: endX, done: true });
        d -= rowLen + turnLen;
      }
    }
    return { pos: pos, cuts: cuts };
  }

  function drawCutRegion(st) {
    // Build clip path of mowed area
    var rowH = geo.rowH;
    ctx.save();
    ctx.beginPath();
    st.cuts.forEach(function (c) {
      var y0 = geo.topInset + c.row * rowH;
      if (c.dir > 0) {
        var x1 = c.done ? W : clamp(c.x, 0, W);
        if (x1 > 0) ctx.rect(0, y0, x1, rowH + 0.6);
      } else {
        var x0 = c.done ? 0 : clamp(c.x, 0, W);
        if (x0 < W) ctx.rect(x0, y0, W - x0, rowH + 0.6);
      }
    });
    var first = st.cuts[0];
    if (first && (first.done || st.cuts.length > 1 || first.x > first.startX + 1)) ctx.rect(0, 0, W, geo.topInset + 0.6);
    ctx.clip();
    // paint alternating stripe textures row by row
    for (var i = -1; i < geo.rows; i++) {
      var tex = i % 2 === 0 ? cutA : cutB;
      var y = geo.topInset + i * rowH;
      var hh = i === -1 ? geo.topInset + 1 : rowH + 1;
      if (i === -1) y = 0;
      ctx.drawImage(tex, 0, y * DPR, W * DPR, hh * DPR, 0, y, W, hh);
      // stripe edge shading for depth
      ctx.fillStyle = 'rgba(0,0,0,.10)'; ctx.fillRect(0, y + rowH - 1.2, W, 1.2);
      ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(0, y, W, 1);
    }
    // logo revealed by mowing
    if (logoReady) ctx.drawImage(logoLayer, 0, 0, W, H);
    ctx.restore();
  }

  function drawMower(pos, p) {
    if (p >= 1) return; // finished: mower has left the lawn
    var s = mowerSprite;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(pos.ang);
    ctx.drawImage(s, -s.anchorX, -s.anchorY, s.cssW, s.cssH);
    ctx.restore();
  }

  function render() {
    if (!ctx || !geo) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.drawImage(tall, 0, 0, W, H);
    var st = pathState(progress);
    drawCutRegion(st);
    drawMower(st.pos, progress);
    var done = progress > 0.985;
    intro.classList.toggle('done', done);
  }

  function computeTarget() {
    var r = intro.getBoundingClientRect();
    var total = intro.offsetHeight - window.innerHeight;
    if (total <= 0) return 1;
    var t = clamp(-r.top / total, 0, 1);
    // finish mowing a bit before the section ends so the logo holds on screen
    return clamp(t / 0.86, 0, 1);
  }

  function tick(t) {
    raf = 0;
    var dt = Math.min(64, t - lastT || 16); lastT = t;
    var k = 1 - Math.pow(0.001, dt / 1000 * 3.2); // smoothing
    progress = lerp(progress, target, k);
    if (Math.abs(progress - target) < 0.0004) progress = target;
    render();
    if (progress !== target) raf = requestAnimationFrame(tick);
  }
  function requestRender() {
    target = reduceMotion ? 1 : computeTarget();
    if (reduceMotion) { progress = 1; render(); return; }
    if (!raf) { lastT = 0; raf = requestAnimationFrame(tick); }
  }

  function initIntro() {
    if (!ctx) return;
    logoImg = new Image();
    logoImg.onload = function () { logoReady = true; layout(); progress = reduceMotion ? 1 : computeTarget(); target = progress; render(); };
    logoImg.onerror = function () { layout(); render(); };
    logoImg.src = 'assets/logo.webp.svg';
    layout();
    progress = target = reduceMotion ? 1 : computeTarget();
    render();
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { layout(); requestRender(); }, 120); });
    window.addEventListener('scroll', requestRender, { passive: true });
  }

  /* ---------- nav state ---------- */
  var mobileBar = document.querySelector('.mobile-bar');
  var contact = document.getElementById('contact');
  function onScrollUI() {
    var y = window.scrollY;
    nav.classList.toggle('scrolled', y > 30);
    if (mobileBar && contact) {
      var cr = contact.getBoundingClientRect();
      var introEnd = intro.getBoundingClientRect().bottom;
      var hide = cr.top < window.innerHeight * 0.9 || (introEnd > window.innerHeight * 1.05 && !reduceMotion);
      mobileBar.classList.toggle('hide', hide);
    }
  }
  window.addEventListener('scroll', onScrollUI, { passive: true });
  window.addEventListener('resize', onScrollUI);

  /* ---------- before/after ---------- */
  var ba = document.getElementById('ba');
  if (ba) {
    var range = ba.querySelector('.ba-range');
    var stage = ba.querySelector('.ba-stage');
    var setPos = function (v) { stage.style.setProperty('--pos', v + '%'); };
    setPos(range.value);
    range.addEventListener('input', function () { setPos(range.value); });
    var drag = function (e) {
      var r = stage.getBoundingClientRect();
      var v = clamp(((e.clientX - r.left) / r.width) * 100, 0, 100);
      range.value = v; setPos(v);
    };
    var dragging = false;
    stage.addEventListener('pointerdown', function (e) { dragging = true; stage.setPointerCapture(e.pointerId); drag(e); });
    stage.addEventListener('pointermove', function (e) { if (dragging) drag(e); });
    stage.addEventListener('pointerup', function () { dragging = false; });
    stage.addEventListener('pointercancel', function () { dragging = false; });
  }

  /* ---------- mowing stripe reveal for photos ---------- */
  function buildStripes(el) {
    var holder = el.querySelector('.mow-stripes');
    if (!holder) return;
    var n = 7;
    holder.style.background = 'none';
    for (var i = 0; i < n; i++) {
      var s = document.createElement('i');
      var top = (i / n) * 100;
      s.style.cssText = 'position:absolute;left:-2%;right:-2%;top:' + top + '%;height:' + (100 / n + 0.4) + '%;' +
        'background:' + (i % 2 ? 'linear-gradient(90deg,#3a7d29,#468f30)' : 'linear-gradient(90deg,#4f9a2f,#5aa836)') + ';' +
        'transition:transform .9s cubic-bezier(.65,0,.25,1) ' + (i * 0.09) + 's;will-change:transform;' +
        'box-shadow:inset 0 -1px 0 rgba(0,0,0,.14), inset 0 1px 0 rgba(255,255,255,.08);';
      holder.appendChild(s);
    }
  }
  var reveals = Array.prototype.slice.call(document.querySelectorAll('.reveal-mow'));
  reveals.forEach(buildStripes);
  function reveal(el) {
    var stripes = el.querySelectorAll('.mow-stripes i');
    stripes.forEach(function (s, i) { s.style.transform = 'translateX(' + (i % 2 ? '-104%' : '104%') + ')'; });
    el.classList.add('in');
  }
  if ('IntersectionObserver' in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { reveal(en.target); io.unobserve(en.target); } });
    }, { threshold: 0.25, rootMargin: '0px 0px -8% 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(reveal);
  }

  initIntro();
  onScrollUI();
})();

/* ===== Video reels: lazy-load on approach, tap to play, one at a time ===== */
(function () {
  var strip = document.getElementById('reelStrip');
  if (!strip) return;
  var reels = Array.prototype.slice.call(strip.querySelectorAll('.reel'));
  function load(reel) {
    var v = reel.querySelector('video');
    if (!v.getAttribute('src') && !v.dataset.loading && v.dataset.src) {
      v.dataset.loading = '1';
      // Videos are stored as base64 text (the deploy path only accepts text files); decode to a playable blob.
      fetch(v.dataset.src).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }).then(function (txt) {
        var bin = atob(txt.replace(/\s+/g, ''));
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        v.setAttribute('src', URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' })));
        v.load();
        if (reel.classList.contains('want-play')) { reel.classList.remove('want-play'); var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      }).catch(function () { delete v.dataset.loading; reel.classList.remove('loading'); });
    }
    return v;
  }
  if ('IntersectionObserver' in window) {
    var near = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { load(en.target); near.unobserve(en.target); }
      });
    }, { rootMargin: '300px 600px' });
    reels.forEach(function (r) { near.observe(r); });
    var vis = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) {
          var v = en.target.querySelector('video');
          if (!v.paused) v.pause();
        }
      });
    }, { threshold: 0.15 });
    reels.forEach(function (r) { vis.observe(r); });
  }
  function pauseOthers(except) {
    reels.forEach(function (r) {
      if (r !== except) { var v = r.querySelector('video'); if (!v.paused) v.pause(); }
    });
  }
  reels.forEach(function (reel) {
    var v = reel.querySelector('video');
    var btn = reel.querySelector('.reel-toggle');
    var sound = reel.querySelector('.reel-sound');
    var title = reel.querySelector('.reel-title').textContent;
    function sync() {
      var playing = !v.paused && !v.ended;
      reel.classList.toggle('playing', playing);
      btn.setAttribute('aria-label', (playing ? 'Pause video: ' : 'Play video: ') + title);
      sound.hidden = !playing && v.currentTime === 0;
    }
    btn.addEventListener('click', function () {
      load(reel);
      if (v.paused) {
        pauseOthers(reel);
        reel.classList.add('loading');
        if (!v.getAttribute('src')) { reel.classList.add('want-play'); return; }
        var p = v.play();
        if (p && p.catch) p.catch(function () { reel.classList.remove('loading'); });
      } else {
        v.pause();
      }
    });
    sound.addEventListener('click', function () {
      v.muted = !v.muted;
      sound.setAttribute('aria-pressed', v.muted ? 'false' : 'true');
      sound.setAttribute('aria-label', v.muted ? 'Turn sound on' : 'Turn sound off');
    });
    v.addEventListener('play', function () { reel.classList.remove('loading'); pauseOthers(reel); sync(); });
    v.addEventListener('playing', function () { reel.classList.remove('loading'); sync(); });
    v.addEventListener('pause', sync);
    v.addEventListener('ended', sync);
    v.addEventListener('waiting', function () { reel.classList.add('loading'); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.reel-arrow'), function (b) {
    b.addEventListener('click', function () {
      var card = strip.querySelector('.reel');
      var step = card ? (card.getBoundingClientRect().width + 16) * 2 : 400;
      strip.scrollBy({ left: step * Number(b.dataset.dir), behavior: 'smooth' });
    });
  });
  strip.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { strip.scrollBy({ left: 300, behavior: 'smooth' }); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { strip.scrollBy({ left: -300, behavior: 'smooth' }); e.preventDefault(); }
  });
})();
