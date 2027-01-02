// Little Prince on the Run: easter-egg runner game on the landing page.
// assets/img/prince-run.png is frontend-samples/little-prince-on-the-run-sprite.png sampled down 9:1
// to its native pixels, with two rose heads moved off the crowns to the gap above the stump. The crash
// poses in the bottom row are the last column of little-prince-crash-sprite.png, sampled down 10.5:1.
(function () {
  // 256x246 sheet, one pixel per game cell. Prince and fox frames sit in 64 px columns.
  var SHEET = new Image();
  SHEET.src = new URL('../img/prince-run.png', document.currentScript.src).href;

  var BIG = [194, 98, 8, 8], SMALL = [208, 99, 6, 6];  // rose heads that float above the crowns
  // r: rect on the sheet. hit: [inset, height] steps the feet must clear. roses: [x, height, rect], placed by
  // the top of the jump arc so the middle one is easy and the outer ones need timing.
  var TREES = [
    { r: [204, 144, 39, 18], hit: [[4, 5], [11, 14]], roses: [] },
    { r: [146, 131, 31, 31], hit: [[4, 20], [10, 26]], roses: [[0, 58, SMALL], [12, 74, SMALL], [23, 64, BIG]] },
    { r: [78, 120, 47, 42], hit: [[4, 28], [14, 37]], roses: [[4, 64, BIG], [21, 76, SMALL], [37, 66, SMALL]] },
    { r: [4, 108, 60, 56], hit: [[5, 38], [14, 48]],
      roses: [[2, 62, SMALL], [15, 72, BIG], [34, 78, SMALL], [48, 66, BIG]] }
  ];
  var GROUND_ROSES = [[8, 168, 16, 22], [41, 170, 16, 20], [69, 178, 22, 11], [102, 166, 20, 24],
                      [140, 170, 11, 20], [166, 170, 22, 20], [230, 166, 20, 24]];

  var egg = document.createElement('button');
  egg.type = 'button';
  egg.className = 'prince-egg';
  egg.setAttribute('aria-label', 'Play Little Prince on the Run');
  document.body.insertBefore(egg, document.querySelector('.site-footer'));  // in flow, so it never covers content

  var G = 1100, V0 = 420;                        // jump peaks ~80 cells, ~0.76 s in the air
  var SPEED0 = 210, SPEED_MAX = 420, ACCEL = 6;  // cells/s
  var AX = 44, BX = AX + 20, HIT_W = 22;         // prince frame x, then his (forgiving) hitbox
  var ROSE = 20;                                 // points per rose
  var CROWDED = 1200;                            // score at which the baobabs are densest
  var FOX_AT = 5000;                             // cells run before the fox joins, ~19 s in

  // widest obstacle of height h that can be jumped at this speed, with 0.15 s of slack
  function room(h, speed) { return (2 * Math.sqrt(V0 * V0 - 2 * G * h) / G - 0.15) * speed - HIT_W; }

  TREES.forEach(function (t) {
    t.hit.forEach(function (s) {
      console.assert(room(s[1], SPEED0) >= t.r[2] - 2 * s[0], 'Prince run: jump too short for baobab', t.r);
    });
  });

  var ov = document.createElement('div');
  ov.className = 'astro-game';
  ov.hidden = true;
  ov.tabIndex = -1;
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-label', 'Little Prince on the Run. Tap, click, or press space to jump.');
  ov.innerHTML = '<canvas></canvas><button type="button" class="astro-close" aria-label="Close game">&times;</button>';
  document.body.appendChild(ov);
  var cv = ov.firstChild, ctx = cv.getContext('2d'), closeBtn = ov.lastChild;

  var coarse = matchMedia('(pointer: coarse)').matches;
  var H, GROUND, W, scale, st, raf, last, hi = 0;
  try { hi = +localStorage.getItem('princeRunHi') || 0; } catch (e) {}

  var stars = [];
  for (var i = 0; i < 70; i++) {
    stars.push({ x: Math.random() * 2000, y: Math.random(), z: 0.03 + Math.random() * 0.15,
                 c: ['#5EDCF4', '#F4D03F', '#F0A6CA'][i % 3] });
  }

  function resize() {
    var rot = coarse && innerHeight > innerWidth;  // portrait phone: rotate the game to landscape
    var w = rot ? innerHeight : innerWidth, h = rot ? innerWidth : innerHeight, dpr = devicePixelRatio || 1;
    ov.classList.toggle('rot', rot);
    ov.style.width = w + 'px';
    ov.style.height = h + 'px';
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    H = Math.max(200, h / 3);                     // ponytail: cap at 3 css px per cell on big screens
    GROUND = Math.round(H - 28);
    scale = cv.height / H;
    W = cv.width / scale;
  }

  function reset() {
    st = { y: 0, vy: 0, speed: SPEED0, dist: 0, picked: 0, trees: [], roses: [], hops: [],
           fox: { y: 0, vy: 0 }, next: 150, over: false, overAt: 0 };
  }

  function score() { return Math.floor(st.dist / 20) + ROSE * st.picked; }

  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  function spawn() {
    var crowd = Math.min(1, score() / CROWDED);    // 0 at the start, 1 when densest
    var n = 1 + Math.floor(Math.random() * (1 + 2 * crowd)), x = W + 10, w = 0, h = 0;
    while (n--) {
      var t = pick(TREES);
      h = Math.max(h, t.hit[1][1]);
      if (w && w + t.r[2] > room(h, st.speed)) break;
      st.trees.push({ t: t, x: x + w });
      if (Math.random() < 0.6) t.roses.forEach(function (o) {
        st.roses.push({ r: o[2], x: x + w + o[0], y: o[1], got: 0 });
      });
      w += t.r[2];
    }
    st.hops.push(x + w / 2);
    var gap = st.speed * (1.7 - 0.7 * crowd + Math.random() * (0.9 - 0.4 * crowd));
    if (Math.random() < 0.5) st.roses.push({ r: pick(GROUND_ROSES), x: x + w + gap * (0.25 + Math.random() / 2), y: 0, got: 0 });
    return w + gap;
  }

  function hits(o) {
    return o.t.hit.some(function (s) {
      return BX < o.x + o.t.r[2] - s[0] && BX + HIT_W > o.x + s[0] && st.y < s[1];
    });
  }

  function touches(o) {                            // whole body, more generous than the baobab hitbox
    return BX - 6 < o.x + o.r[2] && BX + HIT_W + 6 > o.x && st.y < o.y + o.r[3] && st.y + 57 > o.y;
  }

  function fly(b, dt) {                            // exact kinematics, same arc at any frame rate
    if (b.y <= 0 && b.vy <= 0) return;
    b.y += b.vy * dt - G * dt * dt / 2;
    b.vy -= G * dt;
    if (b.y <= 0) b.y = b.vy = 0;
  }

  function foxX() { return Math.min(-3, (st.dist - FOX_AT) / 5 - 64); }  // trots in from the left edge

  function update(dt) {
    st.speed = Math.min(SPEED_MAX, st.speed + ACCEL * dt);
    var dx = st.speed * dt;
    st.dist += dx;
    fly(st, dt);
    fly(st.fox, dt);
    st.trees.forEach(function (o) { o.x -= dx; });
    st.trees = st.trees.filter(function (o) { return o.x + o.t.r[2] > 0; });
    st.roses.forEach(function (o) {
      o.x -= dx;
      if (o.got) o.got += dt;
      else if (touches(o)) { o.got = dt; st.picked++; }
    });
    st.roses = st.roses.filter(function (o) { return o.x + o.r[2] > 0 && o.got < 0.6; });
    st.hops = st.hops.map(function (x) { return x - dx; });
    if (st.fox.y === 0 && st.hops[0] - (foxX() + 32) <= st.speed * V0 / G) {  // peak over the middle
      st.hops.shift();
      st.fox.vy = V0;
    }
    if ((st.next -= dx) <= 0) st.next = spawn();
    if (st.trees.some(hits)) {
      st.over = true;
      st.vy = Math.min(0, st.vy);                  // a mid-air crash drops straight down
      st.fox.vy = Math.min(0, st.fox.vy);
      st.overAt = performance.now();
      if (score() > hi) {
        hi = score();
        try { localStorage.setItem('princeRunHi', hi); } catch (e) {}
      }
    }
  }

  function jump() {
    if (st.over) {
      if (performance.now() - st.overAt > 500) reset();
    } else if (st.y === 0) {
      st.vy = V0;
    }
  }

  function pad(n) { return ('0000' + n).slice(-5); }

  function text(s, x, y, font, color) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }

  function sprite(r, x, y) {                       // y: height of the sprite's bottom above the ground
    ctx.drawImage(SHEET, r[0], r[1], r[2], r[3], Math.round(x), Math.round(GROUND - y - r[3]), r[2], r[3]);
  }

  function draw() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0A0E27';
    ctx.fillRect(0, 0, W, H);

    ctx.globalAlpha = 0.7;
    stars.forEach(function (s) {
      ctx.fillStyle = s.c;
      ctx.fillRect(Math.round(((s.x - st.dist * s.z) % W + W) % W), Math.round(s.y * (GROUND - 10)), 1, 1);
    });
    ctx.fillStyle = '#5EDCF4';
    for (var x = -(st.dist % 23); x < W; x += 23) ctx.fillRect(Math.round(x), GROUND + 6, 7, 1);
    for (x = -((st.dist + 11) % 37); x < W; x += 37) ctx.fillRect(Math.round(x), GROUND + 13, 3, 1);
    ctx.globalAlpha = 1;
    ctx.fillRect(0, GROUND, W, 1);

    var mono = '"Space Mono", monospace';
    var step = Math.floor(st.dist / 30) % 4;       // ~7 poses/s at start, ~14 at top speed
    st.trees.forEach(function (o) { sprite(o.t.r, o.x, 0); });
    st.roses.forEach(function (o) { if (!o.got) sprite(o.r, o.x, o.y); });
    sprite(st.over ? [64, 192, 64, 30] : [64 * (st.fox.y > 0 ? 1 : step), 65, 64, 31], foxX(), st.fox.y);
    sprite(st.over ? [0, 192, 64, 52] : [64 * (st.y > 0 ? (st.vy > 0 ? 3 : 0) : step), 0, 64, 61], AX, st.y);
    ctx.textAlign = 'center';
    st.roses.forEach(function (o) {
      if (o.got && !st.over) text('+' + ROSE, o.x + o.r[2] / 2, GROUND - o.y - o.r[3] - 30 * o.got, '700 9px ' + mono, '#F4D03F');
    });

    ctx.textAlign = 'right';
    text('HI ' + pad(hi), W - 62, 20, '700 9px ' + mono, 'rgba(226, 213, 242, 0.62)');
    text(pad(score()), W - 12, 20, '700 9px ' + mono, '#5EDCF4');
    ctx.textAlign = 'center';
    if (st.over) {
      text('GAME OVER', W / 2, H * 0.36, '700 18px Tektur, monospace', '#F0A6CA');
      text((coarse ? 'TAP' : 'CLICK') + ' TO PLAY AGAIN', W / 2, H * 0.36 + 18, '8px ' + mono, '#E2D5F2');
    } else if (st.dist < 900) {
      text((coarse ? 'TAP' : 'CLICK') + ' TO JUMP THE BAOBABS', W / 2, H * 0.36, '8px ' + mono, '#E2D5F2');
      text('CATCH THE ROSES', W / 2, H * 0.36 + 14, '8px ' + mono, '#E2D5F2');
    }
  }

  function loop(t) {
    var dt = last == null ? 0 : Math.min(0.05, (t - last) / 1000);
    last = t;
    if (!st.over) update(dt);
    else { fly(st, dt); fly(st.fox, dt); }
    draw();
    raf = requestAnimationFrame(loop);
  }

  function open() {
    ov.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    if (coarse && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().then(function () {
        return screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape');
      }).catch(function () {});                  // iPhone has no fullscreen API; .rot covers it
    }
    resize();
    reset();
    last = null;
    raf = requestAnimationFrame(loop);
    ov.focus();
  }

  function close() {
    ov.hidden = true;
    document.documentElement.style.overflow = '';
    cancelAnimationFrame(raf);
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    egg.focus();
  }

  egg.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  closeBtn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  ov.addEventListener('pointerdown', function (e) { e.preventDefault(); jump(); });
  document.addEventListener('keydown', function (e) {
    if (ov.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); jump(); }
  });
  addEventListener('resize', function () { if (!ov.hidden) resize(); });
})();
