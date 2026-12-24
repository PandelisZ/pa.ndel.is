const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// KINETIC TYPE
// Every letter is stretched to fill its cell. Cells near the pointer grow and the
// rest give way, so the word always fills the box exactly.
function initKinetic(box) {
  const heading = box.querySelector('h1');
  const rows = (box.dataset.kinetic || heading.textContent).trim().toUpperCase().split(/\s+/);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.setAttribute('aria-hidden', 'true');

  const SIZE = 200;
  const FONT = `900 ${SIZE}px Archivo`;
  let letters = [];
  let width = 0;
  let height = 0;
  let dpr = 1;
  let frame = null;
  let visible = true;
  let lastPointer = -Infinity;
  const target = { x: 0.3, y: 0.3 };
  const at = { x: 0.3, y: 0.3 };

  function measure() {
    ctx.font = FONT;
    letters = rows.map(row => row.split('').map(char => {
      const m = ctx.measureText(char);
      return {
        char,
        left: m.actualBoundingBoxLeft,
        w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
        up: m.actualBoundingBoxAscent,
        h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
      };
    }));
  }

  function resize() {
    const rect = box.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    draw();
  }

  // Split `total` between items, giving more to those near `focus` (0 to 1).
  function share(weights, total, focus, strength, spread) {
    const sum = weights.reduce((a, b) => a + b, 0);
    let run = 0;
    const grown = weights.map(w => {
      const centre = (run + w / 2) / sum;
      run += w;
      const d = (centre - focus) / spread;
      return w * (1 + strength * Math.exp(-d * d));
    });
    const grownSum = grown.reduce((a, b) => a + b, 0);
    return grown.map(w => w / grownSum * total);
  }

  function draw() {
    const pad = Math.max(12, width * 0.012);
    const gap = Math.max(4, width * 0.006);
    const rowGap = gap * 1.6;
    const innerH = height - pad * 2 - rowGap * (rows.length - 1);
    const heights = share(rows.map(() => 1), innerH, at.y, 1.5, 0.45);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = getComputedStyle(box).color;
    ctx.font = FONT;

    let y = pad;
    letters.forEach((row, r) => {
      const innerW = width - pad * 2 - gap * (row.length - 1);
      const widths = share(row.map(l => l.w), innerW, at.x, 2.6, 0.16);
      let x = pad;
      row.forEach((l, i) => {
        const sx = widths[i] / l.w;
        const sy = heights[r] / l.h;
        ctx.setTransform(sx * dpr, 0, 0, sy * dpr, (x + l.left * sx) * dpr, (y + l.up * sy) * dpr);
        ctx.fillText(l.char, 0, 0);
        x += widths[i] + gap;
      });
      y += heights[r] + rowGap;
    });
  }

  function tick(time) {
    frame = null;
    if (!visible) return;
    // With nobody driving, drift.
    if (time - lastPointer > 1800) {
      target.x = 0.5 + 0.46 * Math.sin(time * 0.00055);
      target.y = 0.5 + 0.5 * Math.sin(time * 0.00037 + 1);
    }
    at.x += (target.x - at.x) * 0.09;
    at.y += (target.y - at.y) * 0.09;
    draw();
    frame = requestAnimationFrame(tick);
  }

  function start() {
    if (!reducedMotion && frame === null) frame = requestAnimationFrame(tick);
  }

  const font = document.fonts ? document.fonts.load(FONT, 'A') : Promise.resolve();
  font.catch(() => {}).then(() => {
    box.appendChild(canvas);
    box.classList.add('is-live');
    measure();
    resize();
    window.addEventListener('resize', resize);
    box.addEventListener('pointermove', event => {
      const rect = box.getBoundingClientRect();
      target.x = (event.clientX - rect.left) / rect.width;
      target.y = (event.clientY - rect.top) / rect.height;
      lastPointer = performance.now();
    });
    new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting;
      if (visible) start();
    }).observe(box);
    start();
  });
}

document.querySelectorAll('[data-kinetic]').forEach(initKinetic);

// ACTIVITY CHART
// One square per day per project. Area is the number of commits.
const ACTIVITY = {
  roder: { name: 'Roder', color: '#ff5a1f' },
  vci: { name: 'vci', color: '#38b98a' },
  'roder-desktop': { name: 'Roder Desktop', color: '#f3cd05' },
  rumomail: { name: 'RumoMail', color: '#ffb0c8' },
  'codex-remote': { name: 'Codex Remote', color: '#5f86ff' },
  'claude-agent-sdk-rust': { name: 'Claude SDK for Rust', color: '#d9d4c4' },
  searchlight: { name: 'Searchlight', color: '#5fc1d6' },
  tuiwright: { name: 'tuiwright', color: '#b9f05a' }
};

function initActivity(root) {
  const chart = root.querySelector('.activity__chart');
  const note = root.querySelector('.activity__note');
  const NS = 'http://www.w3.org/2000/svg';
  const DAY = 86400000;
  const label = (iso, options) => new Date(`${iso}T00:00:00Z`)
    .toLocaleDateString('en-GB', Object.assign({ timeZone: 'UTC' }, options));
  const add = (parent, tag, attrs, text) => {
    const node = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(key => node.setAttribute(key, attrs[key]));
    if (text) node.textContent = text;
    parent.appendChild(node);
    return node;
  };

  fetch('./activity.json').then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }).then(data => {
    const ids = Object.keys(ACTIVITY).filter(id => data.projects[id]);
    const totals = {};
    ids.forEach(id => { totals[id] = data.projects[id].commits.reduce((a, b) => a + b, 0); });
    const all = ids.reduce((sum, id) => sum + totals[id], 0);
    const count = data.projects[ids[0]].commits.length;
    const dates = Array.from({ length: count }, (_, i) =>
      new Date(Date.parse(data.from) + i * DAY).toISOString().slice(0, 10));
    const long = { day: 'numeric', month: 'long' };
    note.textContent = `${all.toLocaleString('en-GB')} of my commits across ${ids.length} open source repos, ` +
      `${label(data.from, long)} to ${label(data.to, long)}. Each square is a day, sized by commits.`;

    const tip = document.createElement('div');
    tip.className = 'activity__tip';
    tip.hidden = true;

    function render() {
      const width = chart.clientWidth;
      const narrow = width < 700;
      const left = narrow ? 0 : 190;
      const right = narrow ? 8 : 60;
      const row = narrow ? 74 : 64;
      const top = 34;
      const step = (width - left - right) / count;
      const scale = narrow ? 3 : 4.6;

      chart.textContent = '';
      const svg = add(chart, 'svg', {
        height: top + ids.length * row + 10,
        role: 'img',
        'aria-label': ids.map(id => `${ACTIVITY[id].name}: ${totals[id]} commits`).join(', ')
      });

      dates.forEach((date, i) => {
        if (date.slice(8) !== '01') return;
        const x = left + i * step;
        add(svg, 'line', { class: 'rule', x1: x, x2: x, y1: 24, y2: top + ids.length * row });
        add(svg, 'text', { class: 'month', x, y: 14 }, label(date, { month: 'short' }));
      });

      ids.forEach((id, r) => {
        const y = top + r * row + (narrow ? 48 : row / 2);
        const group = add(svg, 'g', { class: 'row' });
        const link = add(group, 'a', { href: `https://github.com/${data.projects[id].repo}` });
        add(link, 'text', { class: 'name', x: 0, y: narrow ? y - 28 : y + 5 }, ACTIVITY[id].name);
        add(group, 'text', {
          class: 'total', x: width, y: narrow ? y - 28 : y + 5, 'text-anchor': 'end'
        }, String(totals[id]));
        data.projects[id].commits.forEach((commits, i) => {
          if (!commits) return;
          const side = Math.sqrt(commits) * scale;
          const x = left + (i + 0.5) * step;
          const square = add(group, 'rect', {
            class: 'day', x: x - side / 2, y: y - side / 2, width: side, height: side, fill: ACTIVITY[id].color
          });
          square.addEventListener('pointerenter', () => {
            tip.textContent = `${label(dates[i], long)}: ${commits} commit${commits === 1 ? '' : 's'}`;
            tip.hidden = false;
            const tipX = Math.min(Math.max(0, x - tip.offsetWidth / 2), width - tip.offsetWidth);
            tip.style.transform = `translate(${tipX}px, ${y - side / 2 - 38}px)`;
          });
          square.addEventListener('pointerleave', () => { tip.hidden = true; });
        });
      });
      chart.appendChild(tip);
    }

    render();
    let drawn = chart.clientWidth;
    window.addEventListener('resize', () => {
      if (chart.clientWidth === drawn) return;
      drawn = chart.clientWidth;
      render();
    });
  }).catch(error => {
    console.error('[Activity]', error);
    root.hidden = true;
  });
}

document.querySelectorAll('.activity').forEach(initActivity);

// VISITOR NAME - editable, remembered for the session
document.querySelectorAll('.visitorName').forEach(node => {
  const saved = sessionStorage.getItem('visitorName');
  if (saved) node.textContent = saved;
  node.addEventListener('input', () => {
    sessionStorage.setItem('visitorName', node.textContent.replace(/[{}]/g, ''));
  });
  node.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      node.blur();
    }
  });
});

// README PREVIEW - hover a project in the index to read its README
(function initReadmes() {
  const items = document.querySelectorAll('[data-readme]');
  if (!items.length || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const cache = {};
  const pop = document.createElement('pre');
  pop.className = 'readme-pop';
  pop.setAttribute('aria-hidden', 'true');
  pop.hidden = true;
  document.body.appendChild(pop);
  let current = null;

  const load = url => cache[url] || (cache[url] = fetch(url)
    .then(response => (response.ok ? response.text() : ''))
    .catch(() => ''));

  items.forEach(item => {
    item.addEventListener('mouseenter', () => {
      current = item;
      load(item.dataset.readme).then(text => {
        if (current !== item || !text) return;
        pop.textContent = text.slice(0, 1600);
        pop.hidden = false;
      });
    });
    item.addEventListener('mousemove', event => {
      const x = Math.min(event.clientX + 24, window.innerWidth - 480);
      const below = event.clientY + 24;
      const y = below + 340 > window.innerHeight ? Math.max(70, event.clientY - 364) : below;
      pop.style.left = `${x}px`;
      pop.style.top = `${y}px`;
    });
    item.addEventListener('mouseleave', () => {
      current = null;
      pop.hidden = true;
    });
  });
})();

// ANALYTICS - PostHog EU, project 416365. The key is a public, write-only one.
// Live site only, so local previews and banner renders aren't counted.
if (window.location.hostname === 'pa.ndel.is') {
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://eu-assets.i.posthog.com/static/array.js';
  script.onload = () => window.posthog.init('phc_o3p4Ee4P23QgjAZtYzdEejvk3zfQCqurogPCryJJJZ5p', {
    api_host: 'https://eu.i.posthog.com',
    ui_host: 'https://eu.posthog.com',
    person_profiles: 'identified_only'
  });
  document.head.appendChild(script);
}
