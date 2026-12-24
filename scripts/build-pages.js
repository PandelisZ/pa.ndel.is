// Runs after parcel: prerenders the writing index and every article, then adds the
// search and social tags, clean links, sitemap.xml and 404.html.
const fs = require('fs');
const path = require('path');
const imageSize = require('image-size');
const TurndownService = require('turndown');
const { gfm } = require('turndown-plugin-gfm');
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
  image: `${ORIGIN}/og/home.jpg`,
  description: 'Software engineer in London, founder of Composal and author of open source tools for coding agents.',
  jobTitle: 'Founder',
  knowsAbout: ['Coding agents', 'Developer tools', 'Continuous integration', 'Multi-agent systems', 'Rust', 'Terminal user interfaces', 'Git'],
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

const font = fs.readdirSync(dist).find(file => /^archivo\..*woff2$/.test(file));

// Give local images their real size so the page doesn't jump as they load.
function sizeImages(html) {
  return html.replace(/<img\b[^>]*\bsrc="(\/[^"]+)"[^>]*>/g, (tag, src) => {
    if (/\swidth=/.test(tag)) return tag;
    const { width, height } = imageSize(path.join(dist, src));
    return tag.replace('<img', `<img width="${width}" height="${height}"`);
  }).replace(/(<div class="article-cover"><img width="(\d+)" height="(\d+)")([^>]*?) style="/, (_, start, width, height, rest) =>
    `${start} fetchpriority="high"${rest} style="width: min(100%, ${width}px, calc(76vh * ${(width / height).toFixed(4)})); `);
}

function finish(html, page) {
  const url = page.path && ORIGIN + page.path;
  const description = clip(page.description);
  const meta = (key, name, content) => `<meta ${key}="${name}" content="${escapeHtml(content)}">`;
  const tags = [
    meta('name', 'description', description),
    `<link rel="preload" href="/${font}" as="font" type="font/woff2" crossorigin>`,
    `<link rel="alternate" type="application/rss+xml" title="${SITE}" href="/feed.xml">`
  ];
  if (page.markdown) tags.push(`<link rel="alternate" type="text/markdown" href="${page.markdown}">`);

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
    if (page.updated) tags.push(meta('property', 'article:modified_time', page.updated));
    const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': page.schema(url, image.url, description) });
    tags.push(`<script type="application/ld+json">${json.replace(/</g, '\\u003c')}</script>`);
  }

  html = replaceOnce(html, /<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(page.title)}</title>`);
  html = replaceOnce(html, /<\/head>/, `${tags.join('')}</head>`);
  // Parcel 1 compiles the manifest to JavaScript; link the copied JSON instead.
  html = replaceOnce(html, /(<link rel="manifest" href=")[^"]*/, '<link rel="manifest" href="/manifest.json');
  // Link straight to the URLs the host serves, not ones it redirects.
  return sizeImages(html)
    .replace(/href="(?:\.?\/)?index\.html(#[^"]*)?"/g, (_, hash) => `href="/${hash || ''}"`)
    .replace(/href="(?:\.?\/)?(writing|talks|about)\.html"/g, 'href="/$1"')
    .replace(/href="(?:https:\/\/pa\.ndel\.is)?(\/article\/[^"/#?]+)"/g, 'href="$1/"');
}

const articles = JSON.parse(read('articles.json')).articles;
const local = articles.filter(article => article && article.slug && !article.externalLink);
const template = read('article.html');
const webPage = type => (url, image, description) =>
  [{ '@type': type, '@id': url, url, description, image, author: { '@id': PERSON['@id'] } }, PERSON];

// Say in the HTML what the activity chart shows, for readers that don't run JavaScript.
const activity = JSON.parse(read('activity.json'));
const repos = Object.values(activity.projects);
const commits = repos.reduce((sum, repo) => sum + repo.commits.reduce((a, b) => a + b, 0), 0);
const longDate = date => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long' });

write('index.html', finish(replaceOnce(read('index.html'), /<p class="activity__note">\s*<\/p>/,
  `<p class="activity__note">${commits.toLocaleString('en-GB')} of my commits across ${repos.length} open source repos, ${longDate(activity.from)} to ${longDate(activity.to)}.</p>`), {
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

write('about.html', finish(read('about.html'), {
  path: '/about',
  title: `About ${SITE}, founder of Composal`,
  heading: `About ${SITE}`,
  description: 'Who Pandelis Zembashis is: a software engineer in London, founder of Composal, and author of Roder, vci, RumoMail, Codex Remote, Searchlight and tuiwright.',
  type: 'profile',
  banner: 'about',
  schema: url => [{ '@type': 'ProfilePage', '@id': url, url, name: `About ${SITE}`, mainEntity: { '@id': PERSON['@id'] } }, PERSON]
}));

// The project a post is about, as structured data.
function softwareSchema({ software, repo, site }) {
  return Object.assign({
    '@type': ['SoftwareApplication', 'SoftwareSourceCode'],
    '@id': `${repo}#software`,
    name: software.name,
    description: software.summary,
    url: site,
    sameAs: repo,
    codeRepository: repo,
    programmingLanguage: software.language,
    operatingSystem: software.platform,
    applicationCategory: 'DeveloperApplication',
    author: { '@id': PERSON['@id'] },
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }
  }, software.licence === 'MIT' && { license: 'https://opensource.org/license/mit' },
  software.name === 'RumoMail' && { applicationCategory: 'CommunicationApplication' });
}

local.forEach(article => {
  const html = replaceOnce(template, /<main id="article">[\s\S]*?<\/main>/,
    `<main id="article" data-ready>${renderArticle(article, articles)}</main>`);
  write(`article/${article.slug}/index.html`, finish(html, {
    path: `/article/${encodeURIComponent(article.slug)}/`,
    title: article.seoTitle || `${article.title} | ${SITE}`,
    heading: article.title,
    description: article.excerpt,
    date: article.date,
    updated: article.updated,
    markdown: `/article/${article.slug}/index.md`,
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
      dateModified: article.updated || article.date,
      inLanguage: 'en-GB',
      keywords: article.tags,
      author: { '@id': PERSON['@id'] }
    }, article.sourceLink && { isBasedOn: article.sourceLink },
    article.software && { about: { '@id': `${article.repo}#software` } }), PERSON, {
      '@type': 'BreadcrumbList',
      itemListElement: [['Writing', `${ORIGIN}/writing`], [article.title, url]]
        .map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item }))
    }].concat(article.software ? softwareSchema(article) : [])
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

const urls = [['/'], ['/about'], ['/writing'], ['/talks']]
  .concat(local.map(article => [`/article/${encodeURIComponent(article.slug)}/`, article.updated || article.date]));
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([url, date]) => `  <url><loc>${ORIGIN}${url}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`);

// MARKDOWN - a plain copy of every article, plus llms.txt, for AI tools.
const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
turndown.use(gfm);
const absolute = html => html.replace(/(href|src)="\//g, `$1="${ORIGIN}/`);
const articleUrl = article => `${ORIGIN}/article/${encodeURIComponent(article.slug)}/`;
const sorted = local.slice().sort((a, b) => b.date.localeCompare(a.date));

function markdown(article) {
  const { software } = article;
  const facts = [`Author: ${SITE}`, `Published: ${article.date}`, article.updated && `Updated: ${article.updated}`,
    `URL: ${articleUrl(article)}`, article.sourceLink && `Originally published at: ${article.sourceLink}`,
    article.repo && `Repository: ${article.repo}`, article.site && `Website: ${article.site}`,
    software && `Written in: ${software.language}`, software && `Runs on: ${software.platform}`,
    software && software.licence && `Licence: ${software.licence}`,
    software && software.install && `Install: \`${software.install}\``].filter(Boolean);
  return `# ${article.title}\n\n> ${software ? software.summary : article.excerpt}\n\n${facts.map(fact => `- ${fact}`).join('\n')}\n\n${turndown.turndown(absolute(article.content || ''))}\n`;
}

sorted.forEach(article => write(`article/${article.slug}/index.md`, markdown(article)));

const entry = article => `- [${article.title}](${articleUrl(article)}index.md): ${article.software ? article.software.summary : clip(article.excerpt)}`;
const projects = sorted.filter(article => article.software);
// Nothing public backs these two up yet, so don't point AI tools at them.
const UNCONFIRMED = ['docker-to-podman-migration', 'building-genie'];
const essays = sorted.filter(article => !article.software && !article.sourceLink && !UNCONFIRMED.includes(article.slug));
const archive = sorted.filter(article => article.sourceLink);
const intro = `# ${SITE}\n\n> ${SITE} is a software engineer in London, the founder of Composal (https://composal.com), and the author of open source tools for coding agents.\n`;

write('llms.txt', `${intro}
- [About](${ORIGIN}/about): who he is, what he works on and where he has spoken
- [Talks](${ORIGIN}/talks): conference talks and workshops
- [All writing](${ORIGIN}/writing)
- [GitHub](https://github.com/PandelisZ)
- [Every project post in one file](${ORIGIN}/llms-full.txt)

## Projects

${projects.map(entry).join('\n')}

## Writing

${essays.map(entry).join('\n')}

## Optional

Posts first published at Cosine.

${archive.map(entry).join('\n')}
`);
write('llms-full.txt', `${intro}\n${projects.concat(essays.filter(article => article.slug === 'end-of-the-thread')).map(markdown).join('\n---\n\n')}`);

// FEED
const cdata = text => `<![CDATA[${text.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
write('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
<title>${SITE}</title>
<link>${ORIGIN}/writing</link>
<description>Writing on coding agents, developer tools and open source.</description>
<language>en-gb</language>
<atom:link href="${ORIGIN}/feed.xml" rel="self" type="application/rss+xml"/>
${sorted.slice(0, 20).map(article => `<item>
<title>${escapeHtml(article.title)}</title>
<link>${articleUrl(article)}</link>
<guid>${articleUrl(article)}</guid>
<pubDate>${new Date(`${article.date}T00:00:00Z`).toUTCString()}</pubDate>
<description>${escapeHtml(article.excerpt)}</description>
<content:encoded>${cdata(absolute(article.content || ''))}</content:encoded>
</item>`).join('\n')}
</channel>
</rss>
`);

// HEADERS - files with a content hash in the name never change, so cache them for good.
const hashed = fs.readdirSync(dist).filter(file => /\.[0-9a-f]{8}\.(js|css|woff2|webp|jpg|png)$/.test(file));
write('_headers', hashed.map(file => `/${file}\n  Cache-Control: public, max-age=31536000, immutable\n`).join('') +
  ['og', 'projects', 'articles'].map(dir => `/${dir}/*\n  Cache-Control: public, max-age=86400\n`).join('') +
  `/article/:slug/index.md\n  Link: <${ORIGIN}/article/:slug/>; rel="canonical"\n`);
fs.rmSync(path.join(dist, 'articles.json.backup'), { force: true });

console.log(`Generated ${local.length} article routes, sitemap.xml and 404.html`);
