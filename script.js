(() => {
  // Animacje wejścia działają tylko, gdy ten skrypt się załadował
  document.documentElement.classList.add('js');

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pad = (n) => String(n).padStart(2, '0');
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  /* ---------- Zegar i rok ---------- */
  const clock = document.getElementById('clock');

  function tick() {
    const now = new Date();
    const t = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    if (clock) clock.textContent = t;
  }
  tick();
  setInterval(tick, 1000);

  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  /* ---------- Klapki (split-flap) ---------- */
  const FLAP_CHARS = 'ABCDEFGHIJKLMNOPRSTUWZ0123456789';

  function splitFlap(el, newText) {
    const text = newText ?? el.textContent.trim();
    el.textContent = '';
    el.dataset.final = text;
    delete el.dataset.done;
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = text;
    el.appendChild(sr);
    [...text].forEach((c) => {
      const s = document.createElement('span');
      s.className = 'ch';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = c === ' ' ? ' ' : c;
      el.appendChild(s);
    });
  }

  function scramble(el) {
    if (reduceMotion || el.dataset.done) return;
    el.dataset.done = '1';
    const chars = [...el.querySelectorAll('.ch')];
    const finals = [...el.dataset.final];
    let frame = 0;
    const id = setInterval(() => {
      let settled = 0;
      chars.forEach((ch, i) => {
        if (finals[i] === ' ' || finals[i] === '.' || frame > 6 + i * 2) {
          ch.textContent = finals[i] === ' ' ? ' ' : finals[i];
          settled++;
        } else {
          ch.textContent = pick(FLAP_CHARS);
        }
      });
      frame++;
      if (settled === chars.length) clearInterval(id);
    }, 45);
  }

  /* ---------- Język: EN (domyślny, w HTML) / PL (i18n.js) ---------- */
  const PL = window.I18N_PL || {};
  const textEls = [...document.querySelectorAll('[data-i18n]')];
  const ariaEls = [...document.querySelectorAll('[data-i18n-aria]')];
  const metaDesc = document.querySelector('meta[name="description"]');
  const EN = new Map();
  textEls.forEach((el) => EN.set(el, el.classList.contains('flap') ? el.textContent.trim() : el.innerHTML));
  ariaEls.forEach((el) => EN.set(el, el.getAttribute('aria-label')));
  const enTitle = document.title;
  const enDesc = metaDesc ? metaDesc.content : '';

  // Klapki dzielimy na znaki dopiero po zapamiętaniu angielskich tekstów
  document.querySelectorAll('.flap').forEach((el) => splitFlap(el));

  function setLang(lang, save = true) {
    const pl = lang === 'pl';
    textEls.forEach((el) => {
      const key = el.dataset.i18n;
      const val = pl ? PL[key] : EN.get(el);
      if (val === undefined) return;
      if (el.classList.contains('flap')) {
        splitFlap(el, val);
        if (el.closest('.reveal.in')) scramble(el);
      } else {
        el.innerHTML = val;
      }
    });
    ariaEls.forEach((el) => {
      const val = pl ? PL[el.dataset.i18nAria] : EN.get(el);
      if (val !== undefined) el.setAttribute('aria-label', val);
    });
    document.title = pl && PL['meta.title'] ? PL['meta.title'] : enTitle;
    if (metaDesc) metaDesc.content = pl && PL['meta.description'] ? PL['meta.description'] : enDesc;
    document.documentElement.lang = pl ? 'pl' : 'en';
    document.querySelectorAll('.lang-btn').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
    });
    if (save) {
      try { localStorage.setItem('lang', lang); } catch (e) { /* tryb prywatny */ }
    }
  }

  document.querySelectorAll('.lang-btn').forEach((b) => {
    b.addEventListener('click', () => setLang(b.dataset.lang));
  });

  // ?lang=pl w adresie ma pierwszeństwo, potem zapamiętany wybór, domyślnie angielski
  let initial = new URLSearchParams(location.search).get('lang');
  if (initial !== 'pl' && initial !== 'en') {
    try { initial = localStorage.getItem('lang'); } catch (e) { initial = null; }
  }
  if (initial === 'pl') setLang('pl', false);

  /* ---------- Hero: szkieletowe szafy serwerowe (canvas) ---------- */
  const canvas = document.getElementById('rack');
  if (canvas && canvas.getContext) initRack(canvas);

  function initRack(cv) {
    const ctx = cv.getContext('2d');
    const segs = [];
    const floor = [];
    const leds = [];
    const AMBER = '255,182,77';

    const box = (x0, y0, z0, x1, y1, z1) => {
      const c = [
        [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
        [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
      ];
      [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]
        .forEach(([a, b]) => segs.push([c[a], c[b]]));
    };

    const rack = (x0, z0, w, h, d, step) => {
      box(x0, 0, z0, x0 + w, h, z0 + d);
      const z = z0 + d;
      const inset = 0.13;
      for (let y = 0.18; y + step <= h - 0.08; y += step) {
        const a = y;
        const b = y + step * 0.7;
        const xa = x0 + inset;
        const xb = x0 + w - inset;
        segs.push([[xa, a, z], [xb, a, z]], [[xb, a, z], [xb, b, z]], [[xb, b, z], [xa, b, z]], [[xa, b, z], [xa, a, z]]);
        // szczeliny wentylacyjne
        for (let i = 1; i <= 3; i++) {
          const xs = xa + 0.12 * i;
          segs.push([[xs, a + 0.06, z], [xs, b - 0.06, z]]);
        }
        leds.push({ p: [xb - 0.14, (a + b) / 2, z], ph: Math.random() * 10, sp: rand(0.6, 3.2) });
        leds.push({ p: [xb - 0.28, (a + b) / 2, z], ph: Math.random() * 10, sp: rand(0.4, 1.4) });
      }
      // nóżki
      segs.push([[x0, 0, z0], [x0, -0.12, z0]], [[x0 + w, 0, z], [x0 + w, -0.12, z]]);
    };

    rack(-1, -1, 2, 4.6, 2, 0.4);
    rack(1.4, -0.7, 1.6, 3.2, 1.6, 0.4);
    rack(-3.0, -0.6, 1.6, 2.4, 1.5, 0.4);

    // kable / połączenia nad szafami
    segs.push([[0, 4.6, 0], [0, 5.6, 0]], [[0, 5.6, 0], [2.2, 5.6, 0]], [[2.2, 5.6, 0], [2.2, 3.2, 0.1]]);
    segs.push([[0, 5.6, 0], [-2.2, 5.6, 0]], [[-2.2, 5.6, 0], [-2.2, 2.4, 0.15]]);

    const G = 9;
    for (let i = -G; i <= G; i++) {
      for (let j = -G; j < G; j++) {
        floor.push([[i, 0, j], [i, 0, j + 1]]);
        floor.push([[j, 0, i], [j + 1, 0, i]]);
      }
    }

    // pakiety danych biegnące po podłodze do serwera
    const packets = Array.from({ length: 16 }, () => newPacket());
    function newPacket() {
      const alongX = Math.random() < 0.5;
      const lane = Math.round(rand(-6, 6));
      const dir = Math.random() < 0.5 ? 1 : -1;
      return { alongX, lane, t: dir > 0 ? -G : G, dir, v: rand(1.2, 3.2) };
    }

    let W = 0;
    let H = 0;
    let cx = 0;
    let cy = 0;
    let f = 0;
    const D = 13;
    const tilt = 0.28;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    let mx = 0;
    let tmx = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = cv.clientWidth;
      H = cv.clientHeight;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const narrow = W < 900;
      cx = narrow ? W * 0.62 : W * 0.7;
      cy = narrow ? H * 0.42 : H * 0.5;
      f = Math.min(H * 1.2, W * (narrow ? 1.3 : 0.85));
    }

    let cos = 1;
    let sin = 0;
    function proj(p) {
      const [x, y, z] = p;
      const xr = x * cos + z * sin;
      const zr = -x * sin + z * cos;
      const yy = y - 2.2;
      const y2 = yy * ct + zr * st;
      const z2 = -yy * st + zr * ct;
      const depth = D - z2;
      if (depth < 0.6) return null;
      const s = f / depth;
      return [cx + xr * s, cy - y2 * s, depth];
    }

    function line(a, b) {
      const pa = proj(a);
      const pb = proj(b);
      if (!pa || !pb) return null;
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      return (pa[2] + pb[2]) / 2;
    }

    let last = performance.now();
    let running = true;

    function draw(now) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      mx += (tmx - mx) * 0.04;
      const ang = -0.55 + Math.sin(now * 0.00012) * 0.35 + mx * 0.3;
      cos = Math.cos(ang);
      sin = Math.sin(ang);

      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = 'round';

      // podłoga z zanikaniem w głąb
      for (const s of floor) {
        ctx.beginPath();
        const d = line(s[0], s[1]);
        if (d === null) continue;
        const pa = proj(s[0]);
        const side = pa ? Math.max(0.2, Math.min(1, (pa[0] - W * 0.2) / (W * 0.35))) : 1;
        const a = Math.max(0, Math.min(0.2, 0.26 - (d - 8) * 0.02)) * side;
        if (a <= 0.005) continue;
        ctx.strokeStyle = `rgba(${AMBER},${a})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // pakiety
      for (const p of packets) {
        p.t += p.dir * p.v * dt;
        if (p.t > G || p.t < -G) Object.assign(p, newPacket());
        const pos = p.alongX ? [p.t, 0.01, p.lane] : [p.lane, 0.01, p.t];
        const tail = p.alongX ? [p.t - p.dir * 0.8, 0.01, p.lane] : [p.lane, 0.01, p.t - p.dir * 0.8];
        const a = proj(pos);
        const b = proj(tail);
        if (!a || !b) continue;
        const grad = ctx.createLinearGradient(b[0], b[1], a[0], a[1]);
        grad.addColorStop(0, `rgba(${AMBER},0)`);
        grad.addColorStop(1, `rgba(${AMBER},0.9)`);
        ctx.beginPath();
        ctx.moveTo(b[0], b[1]);
        ctx.lineTo(a[0], a[1]);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // szafy: poświata + ostra linia
      ctx.beginPath();
      for (const s of segs) line(s[0], s[1]);
      ctx.strokeStyle = `rgba(${AMBER},0.09)`;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = `rgba(${AMBER},0.75)`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // diody
      for (const l of leds) {
        const p = proj(l.p);
        if (!p) continue;
        const on = Math.sin(now * 0.001 * l.sp + l.ph) > 0.1;
        const r = Math.max(1, 14 / p[2]);
        ctx.fillStyle = on ? `rgba(${AMBER},1)` : `rgba(${AMBER},0.18)`;
        ctx.fillRect(p[0] - r / 2, p[1] - r / 2, r, r);
        if (on) {
          ctx.fillStyle = `rgba(${AMBER},0.15)`;
          ctx.fillRect(p[0] - r * 1.5, p[1] - r * 1.5, r * 3, r * 3);
        }
      }

      if (running && !reduceMotion) requestAnimationFrame(draw);
    }

    resize();
    window.addEventListener('resize', () => { resize(); if (reduceMotion) draw(performance.now()); });
    window.addEventListener('pointermove', (e) => { tmx = (e.clientX / window.innerWidth) * 2 - 1; }, { passive: true });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => {
        const was = running;
        running = e.isIntersecting;
        if (running && !was && !reduceMotion) {
          last = performance.now();
          requestAnimationFrame(draw);
        }
      }).observe(cv);
    }
    requestAnimationFrame(draw);
  }

  /* ---------- Pojawianie się elementów ---------- */
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        e.target.querySelectorAll('.flap').forEach((f, i) => setTimeout(() => scramble(f), 150 + i * 60));
        io.unobserve(e.target);
      });
    }, { threshold: 0.12 });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('in'));
  }

  /* ---------- Dolny pasek postępu ---------- */
  const fill = document.getElementById('track-fill');
  const stops = [...document.querySelectorAll('.stop')];
  const sections = stops.map((s) => document.querySelector(s.getAttribute('href')));

  function update() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const progress = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
    if (fill) fill.style.transform = `scaleX(${progress})`;

    let active = 0;
    sections.forEach((sec, i) => {
      if (sec && sec.getBoundingClientRect().top <= window.innerHeight * 0.45) active = i;
    });
    if (progress > 0.995) active = sections.length - 1;

    stops.forEach((s, i) => {
      s.classList.toggle('is-active', i === active);
      if (i === active) s.setAttribute('aria-current', 'true');
      else s.removeAttribute('aria-current');
    });

  }

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (!ticking) {
      requestAnimationFrame(() => { update(); ticking = false; });
      ticking = true;
    }
  }, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
