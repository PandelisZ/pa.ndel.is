// Draws the 1200x630 share banners in public/og, one per page and article.
// Usage: npm run og [name ...]   (needs `npx playwright install chromium` once)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const out = path.join(root, 'public', 'og');
const data = file => fs.readFileSync(path.join(root, file)).toString('base64');
const escapeHtml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const YELLOW = '#f3cd05';
const BLACK = '#0b0b0a';

// Same colours as style.scss.
const PROJECTS = {
  roder: ['#ff5a1f', BLACK],
  vci: ['#0c4a35', '#f1f5e6'],
  rumomail: ['#ffb0c8', BLACK],
  'codex-remote': ['#2b5cff', '#ffffff'],
  searchlight: ['#0f3440', '#ffe3c2'],
  tuiwright: ['#b9f05a', BLACK]
};

const base = (bg, fg) => `<style>
  @font-face { font-family: Archivo; src: url(data:font/woff2;base64,${data('fonts/archivo.woff2')}); font-weight: 100 900; font-stretch: 62% 125%; }
  * { box-sizing: border-box; margin: 0; }
  body { position: relative; width: 1200px; height: 630px; overflow: hidden; background: ${bg}; color: ${fg}; font-family: Archivo; }
  h1 { position: absolute; left: 52px; top: 46px; width: 1096px; font-weight: 880; line-height: .94; letter-spacing: -.045em; word-spacing: .06em; text-wrap: balance; }
  footer { position: absolute; left: 54px; right: 54px; bottom: 38px; display: flex; justify-content: space-between; font-size: 32px; font-weight: 700; line-height: 1; }
  img { position: absolute; }
</style>`;

// The homepage hero, drawn by the site's own code.
const kinetic = (words, left) => `${base(YELLOW, BLACK)}<style>
  .kinetic { position: absolute; inset: 24px 38px 96px; }
  .kinetic canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .kinetic h1 { display: none; }
</style><div class="kinetic" data-kinetic="${words}"><h1>${words}</h1></div><footer><span>${left}</span><span>pa.ndel.is</span></footer>`;

function card(article) {
  const title = `<h1 data-fit="${article.cover ? 200 : 460}">${escapeHtml(article.title)}</h1>`;
  const footer = '<footer><span>Pandelis Zembashis</span><span>pa.ndel.is</span></footer>';
  if (article.cover) {
    const [bg, fg] = PROJECTS[article.project];
    return `${base(bg, fg)}<img style="right:52px;top:262px;width:640px" src="data:image/webp;base64,${data(`public${article.cover}`)}">${title}<footer><span>Pandelis Zembashis</span></footer>`;
  }
  const art = (article.content || '').match(/<img[^>]+src="(\/[^"]+\.jpg)"/);
  if (art) {
    return `${base(YELLOW, BLACK)}<img style="left:0;bottom:0;width:1200px;height:480px;object-fit:cover" src="data:image/jpeg;base64,${data(`public${art[1]}`)}">${title.replace('460', '100')}`;
  }
  return (article.sourceLink ? base(BLACK, YELLOW) : base(YELLOW, BLACK)) + title + footer;
}

(async () => {
  const articles = JSON.parse(fs.readFileSync(path.join(root, 'data', 'articles.json'), 'utf8')).articles
    .filter(article => article.slug && !article.externalLink);
  const cards = [
    ['home', kinetic('Pandelis Zembashis', 'Founder of Composal')],
    ['writing', kinetic('Writing', 'Pandelis Zembashis')],
    ['talks', kinetic('Talks', 'Pandelis Zembashis')],
    ['about', kinetic('About', 'Pandelis Zembashis')]
  ].concat(articles.map(article => [article.slug, card(article)]));
  const only = process.argv.slice(2);

  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
  for (const [name, html] of cards) {
    if (only.length && !only.includes(name)) continue;
    await page.goto('about:blank'); // a fresh document, so main.js can run again
    await page.setContent(html);
    if (html.includes('data-kinetic')) await page.addScriptTag({ path: path.join(root, 'main.js') });
    await page.evaluate(async () => {
      await document.fonts.load('880 80px Archivo');
      await Promise.all([...document.images].map(image => image.decode()));
      const title = document.querySelector('h1[data-fit]');
      if (!title) return;
      let size = title.dataset.fit === '460' ? 210 : 132;
      do title.style.fontSize = `${size -= 2}px`;
      while (size > 40 && (title.offsetHeight > +title.dataset.fit || title.scrollWidth > title.clientWidth));
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(out, `${name}.jpg`), type: 'jpeg', quality: 86 });
  }
  await browser.close();
  console.log(`Drew ${only.length || cards.length} banners in public/og`);
})().catch(error => { console.error(error.message); process.exit(1); });
