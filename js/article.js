// Renders one article. The build runs this in Node to prerender /article/<slug>/;
// in the browser it only runs for unbuilt pages and old article.html?id=<slug> links.
(function () {
  const escapeHtml = value => String(value || '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  const formatDate = date => new Date(`${date}T00:00:00Z`)
    .toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });

  function renderSoftware(software) {
    if (!software) return '';
    const rows = [['Written in', software.language], ['Runs on', software.platform], ['Licence', software.licence]]
      .filter(row => row[1]).map(row => `<div><dt>${row[0]}</dt><dd>${escapeHtml(row[1])}</dd></div>`);
    if (software.install) rows.push(`<div><dt>Install</dt><dd><code>${escapeHtml(software.install)}</code></dd></div>`);
    return `<aside class="software" aria-label="About ${escapeHtml(software.name)}">
      <p>${escapeHtml(software.summary)}</p><dl>${rows.join('')}</dl></aside>`;
  }

  function renderArticle(article, articles) {
    const local = articles.filter(item => item && item.slug && !item.externalLink);
    const index = local.findIndex(item => item.slug === article.slug);
    const link = (item, label) => (item
      ? `<a href="/article/${encodeURIComponent(item.slug)}"><span>${label}</span>${escapeHtml(item.title)}</a>` : '');
    const cover = article.cover
      ? `<div class="article-cover"><img src="${escapeHtml(article.cover)}" alt="${escapeHtml(article.coverAlt)}" style="view-transition-name: cover-${escapeHtml(article.slug)}"></div>` : '';
    const project = [
      article.repo && `<a class="btn" href="${escapeHtml(article.repo)}">GitHub</a>`,
      article.site && `<a href="${escapeHtml(article.site)}">Website</a>`
    ].filter(Boolean).join('');
    const content = article.content || `<div class="article-content"><p>${escapeHtml(article.excerpt)}</p></div>`;

    return `<div data-project="${escapeHtml(article.project)}">
      <header class="article-hero${cover ? ' article-hero--cover' : ''}">
        <h1>${escapeHtml(article.title)}</h1>
        <div class="article-facts">
          <a href="/about.html" rel="author">Pandelis Zembashis</a>
          ${article.date ? `<time datetime="${escapeHtml(article.date)}">${formatDate(article.date)}</time>` : ''}
          ${article.readTime ? `<span>${escapeHtml(article.readTime)} read</span>` : ''}
          ${project}
        </div>
        ${cover}
      </header>
      <div class="article-body">${renderSoftware(article.software)}${content}</div>
    </div>
    <nav class="article-next" aria-label="More writing">${link(local[index - 1], 'Previous')}${link(local[index + 1], 'Next')}</nav>`;
  }

  if (typeof document === 'undefined') {
    module.exports = { renderArticle };
    return;
  }

  const root = document.getElementById('article');
  if (!root || root.hasAttribute('data-ready')) return;
  const match = window.location.pathname.match(/^\/article\/([^/]+)\/?$/);
  const slug = match ? decodeURIComponent(match[1])
    : new URLSearchParams(window.location.search).get('id') || window.location.hash.slice(1);

  fetch('/articles.json')
    .then(response => response.json())
    .then(data => {
      const article = data.articles.find(item => item.slug === slug);
      if (!article) {
        root.innerHTML = '<header class="article-hero article-hero--cover"><h1>That article doesn\'t exist</h1></header>' +
          '<p class="article-body"><a href="/writing.html">See all writing</a></p>';
        return;
      }
      document.title = `${article.title} | Pandelis Zembashis`;
      root.innerHTML = renderArticle(article, data.articles);
    })
    .catch(error => {
      console.error('[Article]', error);
      root.innerHTML = '<p class="article-body">The article didn\'t load. Refresh to try again.</p>';
    });
})();
