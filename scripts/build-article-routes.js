const fs = require('fs');
const path = require('path');
const { renderArticle } = require('../js/article');
const { renderWriting } = require('../js/writing');

const distDir = path.join(__dirname, '..', 'dist');
const articleTemplate = path.join(distDir, 'article.html');
const articlesJson = path.join(distDir, 'articles.json');
const articleDir = path.join(distDir, 'article');

if (!fs.existsSync(articleTemplate)) {
  throw new Error(`Missing built article template at ${articleTemplate}`);
}

if (!fs.existsSync(articlesJson)) {
  throw new Error(`Missing built article data at ${articlesJson}`);
}

const data = JSON.parse(fs.readFileSync(articlesJson, 'utf8'));
const articles = Array.isArray(data.articles) ? data.articles : [];
const template = fs.readFileSync(articleTemplate, 'utf8');

const SITE = 'Pandelis Zembashis';
const ORIGIN = 'https://pa.ndel.is';

const escapeHtml = value => String(value == null ? '' : value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

// Use function replacers so "$" sequences in content are never interpreted.
const replaceOnce = (html, pattern, replacement) => html.replace(pattern, () => replacement);

function renderPage(template, article, list) {
  const title = `${article.title} | ${SITE}`;
  const url = `${ORIGIN}/article/${encodeURIComponent(article.slug)}`;
  const description = article.excerpt || '';
  const firstImage = (article.content || '').match(/<img[^>]+src="(\/[^"]+)"/);
  const image = article.image
    ? (/^https?:/.test(article.image) ? article.image : ORIGIN + article.image)
    : firstImage ? ORIGIN + firstImage[1] : `${ORIGIN}/social-banner.png`;

  let html = template;
  html = replaceOnce(html, /<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`);
  html = replaceOnce(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${escapeHtml(title)}">`);
  html = replaceOnce(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${escapeHtml(url)}">`);
  html = replaceOnce(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${escapeHtml(description)}">`);
  html = replaceOnce(html, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${escapeHtml(image)}">`);

  const extraHead = [
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<link rel="canonical" href="${escapeHtml(url)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(description)}">`,
    `<meta name="twitter:image" content="${escapeHtml(image)}">`,
    article.date ? `<meta property="article:published_time" content="${escapeHtml(article.date)}">` : ''
  ].filter(Boolean).join('');
  html = replaceOnce(html, /<\/head>/, `${extraHead}</head>`);

  html = replaceOnce(html, /<main id="article">[\s\S]*?<\/main>/, `<main id="article" data-ready>${renderArticle(article, list)}</main>`);
  return html;
}

const writingPage = path.join(distDir, 'writing.html');
const writingHtml = fs.readFileSync(writingPage, 'utf8');
const emptyIndex = /<main id="writing-index">\s*<\/main>/;
if (!emptyIndex.test(writingHtml)) throw new Error('writing.html has no empty #writing-index to fill');
fs.writeFileSync(writingPage, replaceOnce(writingHtml, emptyIndex, `<main id="writing-index">${renderWriting(articles)}</main>`));

fs.rmSync(articleDir, { recursive: true, force: true });

for (let i = 0; i < articles.length; i++) {
  const article = articles[i];
  if (!article || !article.slug || article.externalLink) continue;

  const routeDir = path.join(articleDir, article.slug);
  fs.mkdirSync(routeDir, { recursive: true });
  fs.writeFileSync(path.join(routeDir, 'index.html'), renderPage(template, article, articles));
}

console.log(`Generated ${articles.filter(article => article && article.slug && !article.externalLink).length} article routes`);
