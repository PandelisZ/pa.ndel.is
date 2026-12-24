// Runs after parcel: prerenders the writing index and every article, then adds the
// search and social tags, clean links, sitemap.xml and 404.html.
const fs = require('fs');
const path = require('path');
const { renderArticle } = require('../js/article');
const { renderWriting } = require('../js/writing');

const SITE = 'Pandelis Zembashis';
const ORIGIN = 'https://pa.ndel.is';
const dist = path.join(__dirname, '..', 'dist');
const read = file => fs.readFileSync(path.join(dist, file), 'utf8');
const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(dist, file)), { recursive: true });
  fs.writeFileSync(path.join(dist, file), text);
};

const escapeHtml = value => String(value == null ? '' : value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

// Function replacer, so "$" in content is never interpreted.
function replaceOnce(html, pattern, replacement) {
  if (!pattern.test(html)) throw new Error(`Built page has no match for ${pattern}`);
  return html.replace(pattern, () => replacement);
}

// Search results cut descriptions at about 160 characters, so end on a whole word.
function clip(text, max = 160) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 3).replace(/\s+\S*$/, '').replace(/[\s,;:.\u2013\u2014-]+$/, '') + '...';
}

const PERSON = {
  '@type': 'Person',
  '@id': `${ORIGIN}/#person`,
  name: SITE,
  url: `${ORIGIN}/`,
  jobTitle: 'Founder',
  worksFor: { '@type': 'Organization', name: 'Composal', url: 'https://composal.com' },
  sameAs: [
    'https://github.com/PandelisZ',
    'https://x.com/pandelisz',
    'https://uk.linkedin.com/in/pandelis',
    'https://stackoverflow.com/users/4038702/pandelis',
    'https://devpost.com/pandelis'
  ]
};

function banner(name, title) {
  if (fs.existsSync(path.join(dist, 'og', `${name}.jpg`))) return { url: `${ORIGIN}/og/${name}.jpg`, alt: title };
  console.warn(`No share banner for "${name}", using the homepage one. Run: npm run og`);
  return { url: `${ORIGIN}/og/home.jpg`, alt: SITE };
}

function finish(html, page) {
  const url = page.path && ORIGIN + page.path;
  const description = clip(page.description);
  const meta = (key, name, content) => `<meta ${key}="${name}" content="${escapeHtml(content)}">`;
  const tags = [meta('name', 'description', description)];

  if (!url) {
    tags.push(meta('name', 'robots', 'noindex'));
  } else {
    const image = banner(page.banner, page.heading);
    tags.push(
      `<link rel="canonical" href="${escapeHtml(url)}">`,
      meta('property', 'og:site_name', SITE),
      meta('property', 'og:type', page.type),
      meta('property', 'og:title', page.heading),
      meta('property', 'og:description', description),
      meta('property', 'og:url', url),
      meta('property', 'og:locale', 'en_GB'),
      meta('property', 'og:image', image.url),
      meta('property', 'og:image:width', '1200'),
      meta('property', 'og:image:height', '630'),
      meta('property', 'og:image:alt', image.alt),
      meta('name', 'twitter:card', 'summary_large_image'),
      meta('name', 'twitter:site', '@pandelisz'),
      meta('name', 'twitter:creator', '@pandelisz')
    );
    if (page.date) tags.push(meta('property', 'article:published_time', page.date));
    const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': page.schema(url, image.url, description) });
    tags.push(`<script type="application/ld+json">${json.replace(/</g, '\\u003c')}</script>`);
  }

  html = replaceOnce(html, /<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(page.title)}</title>`);
  html = replaceOnce(html, /<\/head>/, `${tags.join('')}</head>`);
  // Parcel 1 compiles the manifest to JavaScript; link the copied JSON instead.
  html = replaceOnce(html, /(<link rel="manifest" href=")[^"]*/, '<link rel="manifest" href="/manifest.json');
  // Link straight to the URLs the host serves, not ones it redirects.
  return html
    .replace(/href="(?:\.?\/)?index\.html(#[^"]*)?"/g, (_, hash) => `href="/${hash || ''}"`)
    .replace(/href="(?:\.?\/)?(writing|talks)\.html"/g, 'href="/$1"')
    .replace(/href="(?:https:\/\/pa\.ndel\.is)?(\/article\/[^"/#?]+)"/g, 'href="$1/"');
}

const articles = JSON.parse(read('articles.json')).articles;
const local = articles.filter(article => article && article.slug && !article.externalLink);
const template = read('article.html');
const webPage = type => (url, image, description) =>
  [{ '@type': type, '@id': url, url, description, image, author: { '@id': PERSON['@id'] } }, PERSON];

write('index.html', finish(read('index.html'), {
  path: '/',
  title: `${SITE} | Founder of Composal`,
  heading: `${SITE} | Founder of Composal`,
  description: 'Pandelis Zembashis is the founder of Composal, based in London. He builds open source tools for coding agents, including Roder, vci and Codex Remote.',
  type: 'profile',
  banner: 'home',
  schema: (url, image, description) => [
    { '@type': 'WebSite', '@id': `${ORIGIN}/#website`, url, name: SITE, description, publisher: { '@id': PERSON['@id'] } },
    { '@type': 'ProfilePage', '@id': url, url, name: SITE, mainEntity: { '@id': PERSON['@id'] } },
    PERSON
  ]
}));

write('writing.html', finish(
  replaceOnce(read('writing.html'), /<main id="writing-index">\s*<\/main>/, `<main id="writing-index">${renderWriting(articles)}</main>`), {
    path: '/writing',
    title: `Writing | ${SITE}`,
    heading: `Writing by ${SITE}`,
    description: 'Posts by Pandelis Zembashis on coding agents, developer tools and open source projects, including Roder, vci, RumoMail and Searchlight.',
    type: 'website',
    banner: 'writing',
    schema: webPage('CollectionPage')
  }));

write('talks.html', finish(read('talks.html'), {
  path: '/talks',
  title: `Talks | ${SITE}`,
  heading: `Talks by ${SITE}`,
  description: 'Conference talks, keynotes and workshops by Pandelis Zembashis on AI engineering, multi-agent systems and software development.',
  type: 'website',
  banner: 'talks',
  schema: webPage('CollectionPage')
}));

local.forEach(article => {
  const html = replaceOnce(template, /<main id="article">[\s\S]*?<\/main>/,
    `<main id="article" data-ready>${renderArticle(article, articles)}</main>`);
  write(`article/${article.slug}/index.html`, finish(html, {
    path: `/article/${encodeURIComponent(article.slug)}/`,
    title: `${article.title} | ${SITE}`,
    heading: article.title,
    description: article.excerpt,
    date: article.date,
    type: 'article',
    banner: article.slug,
    schema: (url, image, description) => [Object.assign({
      '@type': 'BlogPosting',
      '@id': url,
      mainEntityOfPage: url,
      headline: article.title,
      description,
      image,
      datePublished: article.date,
      keywords: article.tags,
      author: { '@id': PERSON['@id'] }
    }, article.sourceLink && { isBasedOn: article.sourceLink }), PERSON]
  }));
});

// Without a 404.html, Cloudflare Pages answers every unknown URL with the homepage and a 200.
write('404.html', finish(replaceOnce(template, /<main id="article">[\s\S]*?<\/main>/,
  `<main id="article" data-ready><header class="article-hero article-hero--cover"><h1>That page doesn't exist</h1>
  <div class="article-facts"><a class="btn" href="/">Go to the homepage</a><a href="/writing">See all writing</a></div></header></main>`), {
  title: `Page not found | ${SITE}`,
  description: 'That page does not exist.'
}));

// Only serves old article.html?id=<slug> links.
write('article.html', finish(template, { title: SITE, description: `Writing by ${SITE}.` }));

const urls = [['/'], ['/writing'], ['/talks']]
  .concat(local.map(article => [`/article/${encodeURIComponent(article.slug)}/`, article.date]));
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([url, date]) => `  <url><loc>${ORIGIN}${url}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`);

console.log(`Generated ${local.length} article routes, sitemap.xml and 404.html`);
