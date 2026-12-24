// Tells Bing and other IndexNow search engines about pages changed in the last week.
// Runs after a deploy. A failure here never fails the deploy.
const HOST = 'pa.ndel.is';
const KEY = '52b19e9b29bbe10a856a5754536a8054'; // public: it matches public/<key>.txt, which proves we own the site

(async () => {
  const sitemap = await (await fetch(`https://${HOST}/sitemap.xml`)).text();
  const since = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const urlList = [...sitemap.matchAll(/<loc>(.*?)<\/loc>(?:<lastmod>(.*?)<\/lastmod>)?/g)]
    .filter(([, , date]) => !date || date >= since).map(([, url]) => url);
  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList })
  });
  console.log(`IndexNow: ${response.status} for ${urlList.length} pages`);
})().catch(error => console.warn('IndexNow failed:', error.message));
