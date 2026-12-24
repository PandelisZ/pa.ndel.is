// Deployed by `npm run deploy:cf` as static files on Cloudflare Workers.
export default {
  worker: {
    name: 'pa-ndel-is',
    compatibilityDate: '2026-12-17',
    domains: ['pa.ndel.is'],
    assets: { notFoundHandling: '404-page' }
  }
};
