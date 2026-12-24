// Renders the writing index. The build runs this in Node to prerender the page;
// in the browser it only runs when that hasn't happened (parcel dev server).
(function () {
  const escapeHtml = value => String(value || '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  const formatDate = (date, options) => new Date(`${date}T00:00:00Z`)
    .toLocaleDateString('en-GB', Object.assign({ timeZone: 'UTC', day: 'numeric', month: 'short' }, options));

  const hrefFor = article => article.externalLink || `/article/${encodeURIComponent(article.slug)}`;

  function domain(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch (error) {
      return 'another site';
    }
  }

  function renderCover(article) {
    return `<a class="cover-card" data-project="${escapeHtml(article.project)}" href="${escapeHtml(hrefFor(article))}">
      <h2>${escapeHtml(article.title)}</h2>
      <p>${escapeHtml(article.excerpt)}</p>
      <div class="cover-card__shot"><img src="${escapeHtml(article.cover)}" alt="${escapeHtml(article.coverAlt)}" loading="lazy" style="view-transition-name: cover-${escapeHtml(article.slug)}"></div>
    </a>`;
  }

  function renderRow(article) {
    const external = article.externalLink
      ? `<span class="post-row__where">Read on ${escapeHtml(domain(article.externalLink))}</span>` : '';
    const attrs = article.externalLink ? ' target="_blank" rel="noopener"' : '';
    return `<a class="post-row" href="${escapeHtml(hrefFor(article))}"${attrs}>
      <h3>${escapeHtml(article.title)}</h3>
      <p>${escapeHtml(article.excerpt)}${external}</p>
      <time datetime="${escapeHtml(article.date)}">${formatDate(article.date)}</time>
    </a>`;
  }

  function renderWriting(articles) {
    const sorted = articles
      .filter(article => article && article.title && (article.slug || article.externalLink))
      .slice()
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    const covers = sorted.filter(article => article.cover);
    let year = '';
    const rows = sorted.filter(article => !article.cover).map(article => {
      const next = article.date.slice(0, 4);
      const heading = next === year ? '' : `<h2 class="post-year">${next}</h2>`;
      year = next;
      return heading + renderRow(article);
    });
    return `<div class="covers">${covers.map(renderCover).join('')}</div><div class="post-list">${rows.join('')}</div>`;
  }

  if (typeof document === 'undefined') {
    module.exports = { renderWriting, formatDate };
    return;
  }

  const root = document.getElementById('writing-index');
  if (!root || root.children.length) return;
  fetch('./articles.json')
    .then(response => response.json())
    .then(data => { root.innerHTML = renderWriting(data.articles || []); })
    .catch(error => {
      console.error('[Writing]', error);
      root.innerHTML = '<p class="post-list">The writing index didn\'t load. Refresh to try again.</p>';
    });
})();
