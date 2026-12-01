// Standalone test showroom. Its only upstream is MultiChoice's public website.
import express from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const publicRoot = fileURLToPath(new URL('../luxxy-motors/dist/abaza-test/public/', import.meta.url));
const indexFile = publicRoot + 'index.html';
if (!existsSync(indexFile)) throw new Error('Build the Abaza test storefront before starting it.');
const upstream = 'https://multichoicemotors.co.uk';
const openAccess = process.env.ABAZA_TEST_ACCESS === 'link';
const verifier = process.env.ABAZA_TEST_PASSWORD_SHA256 ?? '';
if (!openAccess && !/^[0-9a-f]{64}$/i.test(verifier)) throw new Error('Configure the preview password verifier or explicitly enable link access.');
const digest = value => createHash('sha256').update(value).digest();
const expected = Buffer.from(verifier, 'hex');

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'private, no-store');
  next();
});
app.get('/healthz', (_req, res) => res.sendStatus(200));
app.get('/robots.txt', (_req, res) => res.type('text').send('User-agent: *\nDisallow: /\n'));
app.use((req, res, next) => {
  if (!openAccess) {
    const auth = /^Basic ([A-Za-z0-9+/=]+)$/i.exec(req.get('authorization') ?? '');
    if (!auth || !timingSafeEqual(digest(Buffer.from(auth[1], 'base64')), expected)) {
      res.set('WWW-Authenticate', 'Basic realm="MultiChoice test showroom", charset="UTF-8"').sendStatus(401);
      return;
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.set('Allow', 'GET, HEAD').status(405).json({ error: 'This test showroom is read only.' });
    return;
  }
  next();
});

const uuid = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
const vehicle = new RegExp('^/vehicles/(?:short/[a-z0-9]{8}|' + uuid + ')$', 'i');
const artwork = new RegExp('^/website-assets/' + uuid + '$', 'i');
const cachedMot = new RegExp('^/vehicles/' + uuid + '/mot-history$', 'i');

app.use('/showroom/api', async (req, res) => {
  const path = req.path;
  if (path === '/reservations/payment-readiness') {
    res.json({ enabled: false, prepared: false, mode: null });
    return;
  }
  if (artwork.test(path)) {
    res.redirect(302, upstream + '/api' + path);
    return;
  }
  const url = new URL(upstream + '/api' + path);
  if (path === '/enquiries/availability' && typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)) {
    url.searchParams.set('date', req.query.date);
  } else if (path === '/mot-mileage-estimate' && typeof req.query.registration === 'string' && /^[A-Z0-9]{2,8}$/i.test(req.query.registration)) {
    url.searchParams.set('registration', req.query.registration.toUpperCase());
    url.searchParams.set('identity', 'dvla');
  } else if (path === '/postcodes/delivery-estimate' && typeof req.query.postcode === 'string' && /^[A-Z0-9 ]{5,9}$/i.test(req.query.postcode)) {
    url.searchParams.set('postcode', req.query.postcode.trim());
  } else if (cachedMot.test(path)) {
    url.searchParams.set('cacheOnly', 'true');
  } else if (!['/stock', '/features', '/dealer-settings'].includes(path) && !vehicle.test(path)) {
    res.status(404).json({ error: 'Unavailable in the test showroom.' });
    return;
  }
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      res.status(response.status === 404 ? 404 : 502).json({ error: 'Public showroom data is unavailable.' });
      return;
    }
    const data = await response.json();
    if (path === '/dealer-settings') data.presentation = { ...data.presentation, websiteTemplate: 'abaza' };
    res.json(data);
  } catch {
    res.status(502).json({ error: 'The public showroom could not be reached. Please try again.' });
  }
});

app.get('/', (_req, res) => res.redirect(302, '/showroom/'));
const pages = /^\/showroom(?:\/(?:stock|contact|warranty|delivery|compare|enquire|saved|(?:cars|vehicle|s)\/[a-z0-9-]+))?\/?$/i;
app.get(pages, (_req, res) => res.sendFile(indexFile, { cacheControl: false }));
for (const directory of ['assets', 'brand', 'fonts']) {
  app.use('/' + directory, express.static(publicRoot + directory, { index: false, redirect: false, cacheControl: false }));
}
app.use((_req, res) => res.sendStatus(404));
app.listen(Number(process.env.PORT || 4178), '0.0.0.0');
