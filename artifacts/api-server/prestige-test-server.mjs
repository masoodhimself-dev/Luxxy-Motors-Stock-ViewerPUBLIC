// Standalone test showroom. Its only upstream is MultiChoice's public website.
import express from 'express';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const publicRoot = fileURLToPath(new URL('../luxxy-motors/dist/prestige-test/public/', import.meta.url));
const indexFile = publicRoot + 'preview/prestige-showroom.html';
if (!existsSync(indexFile)) throw new Error('Build the Prestige test storefront before starting it.');
const upstream = 'https://multichoicemotors.co.uk';
const showroom = '/platform/preview/multi-choice-motors/template/prestige-autohaus/0';

// Supplement only this dealer's test vehicle detail. The official feed remains
// authoritative for inventory, and a description edit invalidates its reviewed excerpts.
const equipmentRecords = JSON.parse(readFileSync(new URL('./prestige-test-equipment.json', import.meta.url), 'utf8'));
function addTestEquipment(car) {
  const record = equipmentRecords[car.advertId];
  const extras = car.sourceExtras;
  if (!record || extras?.officialCazooVehicleId !== car.advertId || extras.publicVehicleCode !== record.vehicleCode ||
      car.make !== record.make || car.model !== record.model || car.year !== record.year) return;
  const text = car.specifications?.description ?? extras.advertDescription;
  const matchesDescription = record.description && typeof text === 'string' &&
    createHash('sha256').update(text).digest('hex') === record.description.sha256;
  if (record.advert || matchesDescription) {
    extras.prestigeTestEquipment = {
      ...(record.advert && { advert: record.advert }),
      ...(matchesDescription && { sellerDescriptionItems: record.description.items }),
    };
  }
}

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

app.use(showroom + '/api', async (req, res) => {
  const path = req.path;
  if (path === '/reservations/payment-readiness') {
    res.json({ enabled: false, prepared: false, mode: null });
    return;
  }
  if (artwork.test(path) || path === '/demo-logo') {
    res.redirect(302, upstream + '/api' + path + (path === '/demo-logo' && req.query.variant === 'footer' ? '?variant=footer' : ''));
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
    if (vehicle.test(path)) addTestEquipment(data);
    if (path === '/dealer-settings') data.presentation = { ...data.presentation, websiteTemplate: 'prestige-autohaus' };
    res.json(data);
  } catch {
    res.status(502).json({ error: 'The public showroom could not be reached. Please try again.' });
  }
});

app.get('/', (_req, res) => res.redirect(302, showroom + '/'));
const page = /^\/(?:stock|contact|warranty|enquire|saved|(?:cars|vehicle|s)\/[a-z0-9-]+)?\/?$/i;
app.use(showroom, (req, res, next) => {
  if (!page.test(req.path)) return next();
  const nativePage = /^\/(?:stock|(?:cars|s|vehicle)\/[a-z0-9-]+)?\/?$/i.test(req.path);
  res.sendFile(nativePage ? publicRoot + 'brand/prestige/showroom.html' : indexFile, { cacheControl: false });
});
for (const directory of ['assets', 'brand', 'fonts', 'licences']) {
  app.use('/' + directory, express.static(publicRoot + directory, { index: false, redirect: false, cacheControl: false }));
}
app.use((_req, res) => res.sendStatus(404));
app.listen(Number(process.env.PORT || 4178), '0.0.0.0');
