import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import express from 'express';
import { GetDealerSettingsResponse, GetEnquiryAvailabilityResponse, GetPlatformDealerWebsiteTemplateResponse, GetStockResponse, UpdateDealerSettingsBody, UpdatePlatformDealerWebsiteTemplateResponse } from '@workspace/api-zod';
import { WEBSITE_TEMPLATES, isWebsiteTemplateId, resolveWebsiteTemplateId } from '@workspace/vehicle-meta/website-templates';
import { db, pool, engine, dealerDemosTable, dealerDomainsTable, dealerSettingsTable, dealershipsTable, vehiclesTable } from './test/tenant-test-db';
import { resolveTenant } from './middlewares/tenant';
import { PostgresSettingsVersionStore } from './lib/settings-versions';
import { serveFrontend } from './lib/serve-frontend';
import { newDealerSettings } from './routes/dealer-settings';
import platformRouter from './routes/platform-dealers';
import previewRouter, { demoShowcaseRouter } from './routes/platform-website-preview';
import publicRouter from './routes/index';
import { motService } from './lib/mot-storage';
import { makeDemoShowcaseLink } from './lib/demo-showcase';
import { privateRequestLogUrl } from './middlewares/private-capability';

test('website template registry preserves old values and agrees with the public settings contract', () => {
  const defaults = newDealerSettings('Fictional dealer');
  assert.equal(resolveWebsiteTemplateId(undefined), 'existing');
  assert.equal(resolveWebsiteTemplateId('unrecognised'), 'existing');
  assert.deepEqual(WEBSITE_TEMPLATES.filter(template => !template.legacy).map(template => template.id), ['showroom', 'modern-showroom', 'grand-touring', 'forecourt', 'autodeal', 'panorama', 'regent-lane', 'borz', 'brierfield', 'abaza', 'prestige-autohaus']);
  for (const { id } of WEBSITE_TEMPLATES) {
    assert.equal(isWebsiteTemplateId(id), true);
    assert.equal(resolveWebsiteTemplateId(id), id);
    const config = { ...defaults, presentation: { websiteTemplate: id } };
    assert.equal(UpdateDealerSettingsBody.parse(config).presentation?.websiteTemplate, id);
    assert.equal(GetDealerSettingsResponse.parse(config).presentation?.websiteTemplate, id);
  }
  for (const value of ['', 'Showroom', '../showroom', true, null]) assert.equal(isWebsiteTemplateId(value), false);
  assert.equal(GetDealerSettingsResponse.parse(defaults).presentation?.websiteTemplate, undefined);
});

test('per-dealer template previews and publications are private, scoped and revision guarded', async context => {
  process.env.MULTI_TENANT_ENABLED = 'true';
  process.env.PLATFORM_ADMIN_HOST = 'admin.example.test';
  process.env.PLATFORM_ADMIN_USER_IDS = 'user_admin';
  process.env.SESSION_SECRET = 'fictional template demo signing key for isolated tests only';
  const directory = await mkdtemp(join(tmpdir(), 'website-template-test-'));
  await writeFile(join(directory, 'index.html'), '<html><head><title>Website</title></head><body><div id="root"></div></body></html>');
  await mkdir(join(directory, 'borz-template', 'assets', 'css'), { recursive: true });
  const borzShell = '<html><head><title>Borz shell</title><link rel="stylesheet" href="assets/css/styles.css"></head><body><div data-borz-fixture></div><a href="used-cars.html?make=Lexus#results">Stock</a><a href="contact.html">Enquire</a></body></html>';
  for (const name of ['index', 'used-cars', 'vehicle', 'finance', 'contact']) {
    await writeFile(join(directory, 'borz-template', name + '.html'), borzShell);
  }
  await writeFile(join(directory, 'borz-template', 'sell-your-car.html'), '<html><head></head><body><main><h1>Sell your car</h1><div data-borz-valuation></div></main></body></html>');
  await writeFile(join(directory, 'borz-template', 'assets', 'css', 'styles.css'), 'body{color:black}');
  for (const file of (await readdir('../../lib/db/drizzle')).filter(name => /^\d+.*\.sql$/.test(name)).sort()) {
    await engine.exec(await readFile(join('../../lib/db/drizzle', file), 'utf8'));
  }
  // PGlite runs the real settings transaction and history SQL. It has no sessions
  // competing for advisory locks; skip only that PostgreSQL lock primitive.
  context.mock.method(pool, 'connect', async () => ({
    query: async (sql: string, parameters?: unknown[]) => /pg_advisory_xact_lock/.test(sql) ? { rows: [] } : engine.query<Record<string, any>>(sql, parameters),
    release() {},
  }));
  const firstConfig = {
    ...newDealerSettings('Alpha Test Motors'),
    presentation: { pageColour: '#112233', heroImagePosition: 'right', websiteCopy: { stockTitle: 'Alpha stock' }, customFutureField: { retain: true } },
    publicOnlineReservations: false, onlineReservation: { privateFixture: 'retain-alpha-private' }, recentHandovers: { enabled: false },
    futurePrivateSetting: { nested: ['keep', 12, false] },
  };
  const secondConfig = { ...newDealerSettings('Bravo Test Motors'), presentation: { websiteTemplate: 'classic' } };
  const dealers = [
    { id: 'template-alpha', name: 'Alpha Test Motors', status: 'active' as const, revision: 7, config: firstConfig },
    { id: 'template-bravo', name: 'Bravo Test Motors', status: 'draft' as const, revision: 2, config: secondConfig },
    { id: 'template-demo', name: 'Demo Test Motors', status: 'active' as const, revision: 0, config: newDealerSettings('Demo Test Motors') },
  ];
  for (const dealer of dealers) {
    await db.insert(dealershipsTable).values({ id: dealer.id, name: dealer.name, status: dealer.status,
      canonicalOrigin: `https://${dealer.id}.example.test`, stockPlatform: 'autotrader', retailerId: dealer.id, sourceUrl: 'https://www.autotrader.co.uk/fictional-dealer' });
    await db.insert(dealerSettingsTable).values({ dealerId: dealer.id, revision: dealer.revision, config: dealer.config });
    await db.insert(dealerDomainsTable).values({ dealerId: dealer.id, hostname: `${dealer.id}.example.test`, verified: true, verificationToken: 'test-fixture' });
  }
  const borzTenant = 'template-borz-opted-in';
  await db.insert(dealershipsTable).values({ id: borzTenant, name: 'Borz Opted In Motors', status: 'active',
    canonicalOrigin: `https://${borzTenant}.example.test`, stockPlatform: 'autotrader', retailerId: borzTenant, sourceUrl: 'https://www.autotrader.co.uk/fictional-dealer' });
  await db.insert(dealerSettingsTable).values({ dealerId: borzTenant, revision: 0, config: { ...newDealerSettings('Borz Opted In Motors'), presentation: { websiteTemplate: 'borz' } } });
  await db.insert(dealerDomainsTable).values({ dealerId: borzTenant, hostname: `${borzTenant}.example.test`, verified: true, verificationToken: 'test-fixture' });
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+p1LkAAAAASUVORK5CYII=';
  const demoExpiry = new Date(Date.now() + 3 * 86_400_000);
  await db.insert(dealerDemosTable).values({ dealerId: 'template-demo', recipient: 'operator@example.test', expiresAt: demoExpiry, updatedBy: 'user_admin', logoData: `data:image/png;base64,${pixel}` });
  const carIds = ['89a8d499-6ca1-4ea1-a865-d96929508008', 'c4b30998-0d10-4973-9b06-44901c350e03', 'ba17c184-ce9b-4104-b7d5-a9450b94d9bc'];
  for (let index = 0; index < carIds.length; index++) await db.insert(vehiclesTable).values({ id: carIds[index], dealerId: dealers[index]!.id,
    source: 'autotrader', advertId: `template-car-${index}`, title: `Fictional vehicle ${index}`, sourcePrice: 10000, registration: index === 0 ? 'AB12CDE' : 'CD34EFG' });

  const app = express();
  app.use('/showcase', demoShowcaseRouter);
  app.use(express.json());
  app.use('/api/platform', platformRouter);
  app.use('/platform/preview/:dealerId/template/:templateId/:templateRevision', previewRouter);
  app.use('/platform/preview/:dealerId', previewRouter);
  app.use((req, res, next) => res.locals.privateWebsitePreview === true ? next() : resolveTenant(req, res, next));
  app.use('/api', publicRouter);
  serveFrontend(app, directory);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No isolated test server');
  const request = (path: string, { method = 'GET', body, user = 'user_admin', host = 'admin.example.test', origin, revision }: {
    method?: string; body?: unknown; user?: string; host?: string; origin?: string; revision?: string;
  } = {}) => new Promise<Response>((resolve, reject) => {
    const outgoing = httpRequest({ hostname: '127.0.0.1', port: address.port, path, method, headers: {
      host, 'x-test-user': user, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(origin ? { origin } : {}), ...(revision === undefined ? {} : { 'If-Match': revision }),
    } }, incoming => {
      const chunks: Buffer[] = [];
      incoming.on('data', chunk => chunks.push(Buffer.from(chunk)));
      incoming.on('end', () => {
        const headers = new Headers();
        for (const [key, value] of Object.entries(incoming.headers)) if (typeof value === 'string') headers.set(key, value);
        resolve(new Response(chunks.length ? new Uint8Array(Buffer.concat(chunks)) : null, { status: incoming.statusCode, headers }));
      });
    });
    outgoing.on('error', reject); outgoing.end(body === undefined ? undefined : JSON.stringify(body));
  });
  const statePath = '/api/platform/dealers/template-alpha/website-template';
  const previewPath = '/platform/preview/template-alpha/template/modern-showroom/7';
  const stored = async (id = 'template-alpha') => (await engine.query<{ config: Record<string, any>; revision: number }>('SELECT config,revision FROM dealer_settings WHERE dealer_id=$1', [id])).rows[0]!;
  const history = async () => (await engine.query<{ dealer_id: string; revision: number; action: string; config: Record<string, any> }>('SELECT * FROM dealer_settings_versions ORDER BY dealer_id,revision')).rows;
  try {
    await context.test('only the Platform Admin origin and account can read, preview or apply', async () => {
      for (const options of [{ user: '' }, { user: 'user_dealer_owner' }, { host: 'template-alpha.example.test' }, { origin: 'https://untrusted.example.test' }]) {
        assert.equal((await request(statePath, options)).status, 403);
        assert.equal((await request(previewPath + '/api/dealer-settings', options)).status, 403);
        assert.equal((await request(statePath, { ...options, method: 'PATCH', revision: '7', body: { template: 'showroom', reviewed: true } })).status, 403);
      }
      assert.equal((await request('/api/platform/dealers/missing-dealer/website-template')).status, 404);
    });
    await context.test('current selection reads do not default or publish settings', async () => {
      const response = await request(statePath);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('etag'), '"7"');
      assert.match(response.headers.get('cache-control') ?? '', /no-store/);
      const rawState = await response.json();
      const state = GetPlatformDealerWebsiteTemplateResponse.parse(rawState);
      assert.equal(state.currentTemplate, 'existing');
      assert.equal(state.previewPath, '/platform/preview/template-alpha');
      assert.deepEqual(state.templates.map((template: { id: string }) => template.id), WEBSITE_TEMPLATES.map(template => template.id));
      assert.equal(JSON.stringify(rawState).includes('retain-alpha-private'), false);
      assert.deepEqual(await stored(), { config: firstConfig, revision: 7 });
      assert.deepEqual(await history(), []);
    });
    for (const template of ['brierfield', 'abaza', 'prestige-autohaus']) await context.test(`the private ${template} booking page can read appointment times but cannot create enquiries`, async () => {
      const base = `/platform/preview/template-alpha/template/${template}/7`;
      const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      const availability = await request(base + '/api/enquiries/availability?date=' + date);
      assert.equal(availability.status, 200, await availability.clone().text());
      assert.equal(GetEnquiryAvailabilityResponse.parse(await availability.json()).date, date);
      assert.equal((await request(base + '/api/enquiries', { method: 'POST', body: {} })).status, 405);
      assert.equal((await request(base + '/api/enquiries')).status, 404);
      assert.equal((await request(previewPath + '/api/enquiries/availability?date=' + date)).status, 404);
    });
    await context.test('active, draft and demo candidate pages remain read only and tenant scoped', async () => {
      const beforeStock = (await engine.query('SELECT * FROM vehicles ORDER BY id')).rows;
      const settings = await request(previewPath + '/api/dealer-settings');
      assert.equal(settings.status, 200, await settings.clone().text());
      const rawConfig = await settings.json();
      const config = GetDealerSettingsResponse.parse(rawConfig);
      assert.equal(config.identity.name, 'Alpha Test Motors');
      assert.equal(config.presentation?.websiteTemplate, 'modern-showroom');
      assert.equal(config.presentation?.pageColour, '#112233');
      assert.equal(typeof rawConfig === 'object' && rawConfig !== null && 'futurePrivateSetting' in rawConfig, false);
      const autoDeal = await request('/platform/preview/template-alpha/template/autodeal/7/api/dealer-settings');
      assert.equal(autoDeal.status, 200, await autoDeal.clone().text());
      assert.equal(GetDealerSettingsResponse.parse(await autoDeal.json()).presentation?.websiteTemplate, 'autodeal');
      const regentLane = await request('/platform/preview/template-alpha/template/regent-lane/7/api/dealer-settings');
      assert.equal(regentLane.status, 200, await regentLane.clone().text());
      assert.equal(GetDealerSettingsResponse.parse(await regentLane.json()).presentation?.websiteTemplate, 'regent-lane');
      const html = await request(previewPath + '/stock');
      assert.equal(html.status, 200, await html.clone().text());
      assert.match(html.headers.get('x-robots-tag') ?? '', /noindex/);
      assert.match(html.headers.get('cache-control') ?? '', /no-store/);
      assert.match(await html.text(), /template-alpha\.example\.test/);
      const stock = await request(previewPath + '/api/stock');
      assert.deepEqual(GetStockResponse.parse(await stock.json()).cars.map(car => car.id), [carIds[0]]);
      assert.equal((await request(previewPath + '/api/vehicles/' + carIds[1])).status, 404);
      const draft = await request('/platform/preview/template-bravo/template/panorama/2/api/dealer-settings');
      assert.equal(draft.status, 200);
      assert.equal(GetDealerSettingsResponse.parse(await draft.json()).identity.name, 'Bravo Test Motors');
      const logo = await request('/platform/preview/template-demo/template/forecourt/0/api/demo-logo');
      assert.equal(logo.status, 200);
      assert.equal(logo.headers.get('content-type'), 'image/png');
      assert.equal(Buffer.from(await logo.arrayBuffer()).toString('base64'), pixel);
      const lookup = context.mock.method(motService, 'lookup', async () => { throw Error('Provider calls are forbidden in template previews'); });
      assert.equal((await request(previewPath + '/api/vehicles/' + carIds[0] + '/mot-history?cacheOnly=false')).status, 200);
      assert.equal(lookup.mock.callCount(), 0);
      assert.equal((await request(previewPath + '/api/enquiries', { method: 'POST', body: {} })).status, 405);
      assert.equal((await request(previewPath + '/api/dealer-settings', { method: 'PATCH', body: {} })).status, 405);
      assert.deepEqual(await stored(), { config: firstConfig, revision: 7 });
      assert.deepEqual((await engine.query('SELECT * FROM vehicles ORDER BY id')).rows, beforeStock);
      assert.deepEqual(await history(), []);
    });
    await context.test('Borz document and stock routes use only the admitted dealer scope', async () => {
      const base = '/platform/preview/template-alpha/template/borz/7';
      const html = await request(base + '/stock');
      assert.equal(html.status, 200, await html.clone().text());
      assert.match(html.headers.get('x-robots-tag') ?? '', /noindex/);
      const markup = await html.text();
      assert.ok(markup.includes('data-borz-fixture'));
      assert.ok(markup.includes(`"stockUrl":"${base}/api/stock"`));
      assert.ok(markup.includes(`href="${base}/stock?make=Lexus#results"`));
      assert.ok(markup.includes('href="/borz-template/assets/css/styles.css"'));
      assert.ok(markup.includes('"readOnly":true'));
      assert.equal((await request(base + '/finance')).status, 200);
      assert.equal((await request(base + '/api/enquiries', { method: 'POST', body: {} })).status, 405);
      assert.equal((await request(base + '/stock', { user: '' })).status, 403);
      assert.deepEqual(GetStockResponse.parse(await (await request(base + '/api/stock')).json()).cars.map(car => car.id), [carIds[0]]);
      assert.equal((await request(base + '/api/vehicles/' + carIds[1])).status, 404);
      for (const route of ['/sell-your-car', '/part-exchange']) {
        const live = await request(route, { host: `${borzTenant}.example.test` });
        assert.equal(live.status, 200);
        assert.match(await live.text(), /<div data-borz-valuation="live"><div id="root"><\/div>/);
        const preview = await request(base + route);
        assert.equal(preview.status, 200);
        assert.match(await preview.text(), /<div data-borz-valuation="preview"><div id="root"><\/div>/);
      }
      const publicBorz = await request('/stock', { host: `${borzTenant}.example.test` });
      assert.equal(publicBorz.status, 200, await publicBorz.clone().text());
      assert.ok((await publicBorz.text()).includes('"readOnly":false'));
      assert.ok(!(await (await request('/stock', { host: 'template-alpha.example.test' })).text()).includes('data-borz-fixture'));
      for (const file of ['/borz-template/index.html', '/%62orz-template/used-cars.html', '/borz-template/assets/js/admin.html']) {
        assert.equal((await request(file, { host: 'template-alpha.example.test' })).status, 404);
      }
      assert.equal((await request('/borz-template/assets/css/styles.css')).status, 200);
      const showcase = makeDemoShowcaseLink('template-demo', { templates: ['borz'], days: 1 }, demoExpiry)!;
      const showcaseBorz = await request(showcase.path + '/design/borz/contact', { user: '' });
      assert.equal(showcaseBorz.status, 200, await showcaseBorz.clone().text());
      assert.ok((await showcaseBorz.text()).includes(`"stockUrl":"${showcase.path}/design/borz/api/stock"`));
      assert.deepEqual(await stored(), { config: firstConfig, revision: 7 });
    });
    await context.test('ordinary previews keep their restrictions and bad candidates fail closed', async () => {
      assert.equal((await request('/platform/preview/template-alpha/api/stock')).status, 404);
      assert.equal((await request('/platform/preview/template-bravo/api/dealer-settings')).status, 200);
      for (const suffix of ['unknown/7', 'Showroom/7', 'showroom/-1', 'showroom/1.5', 'showroom/9007199254740992']) {
        assert.equal((await request('/platform/preview/template-alpha/template/' + suffix + '/api/dealer-settings')).status, 400);
      }
      const stale = await request('/platform/preview/template-alpha/template/showroom/6/api/dealer-settings');
      assert.equal(stale.status, 409);
      assert.equal((await stale.json() as { revision: number }).revision, 7);
      assert.equal((await request('/platform/preview/template-alpha/template/classic/7/api/dealer-settings')).status, 200);
    });
    await context.test('only an administrator can share up to three distinct designs on a current demo', async () => {
      const path = '/api/platform/dealers/template-demo/demo-links';
      const body = { templates: ['regent-lane'], days: 1 };
      assert.equal((await request(path, { method: 'POST', body, user: '' })).status, 403);
      assert.equal((await request(path, { method: 'POST', body, user: 'user_dealer_owner' })).status, 403);
      assert.equal((await request(path, { method: 'POST', body, origin: 'https://untrusted.example.test' })).status, 403);
      assert.equal((await request('/api/platform/dealers/template-alpha/demo-links', { method: 'POST', body })).status, 404);
      for (const invalid of [
        { templates: [], days: 1 }, { templates: ['showroom', 'panorama', 'forecourt', 'autodeal'], days: 1 },
        { templates: ['regent-lane', 'regent-lane'], days: 1 }, { templates: ['unknown'], days: 1 },
        { templates: ['regent-lane'], days: 30 }, { ...body, dealerId: 'template-alpha' },
      ]) assert.equal((await request(path, { method: 'POST', body: invalid })).status, 400);
      const response = await request(path, { method: 'POST', body });
      assert.equal(response.status, 201);
      const issued = await response.json() as { path: string; expiresAt: string };
      assert.match(issued.path, /^\/showcase\/[A-Za-z0-9_-]+$/);
      assert.ok(Date.parse(issued.expiresAt) <= Date.now() + 86_400_000);
      assert.ok(Date.parse(issued.expiresAt) > Date.now() + 86_390_000);
    });
    await context.test('one link serves only its chosen designs and their shared demo stock without sign-in', async () => {
      const designs = ['regent-lane', 'modern-showroom', 'autodeal'];
      const response = await request('/api/platform/dealers/template-demo/demo-links', { method: 'POST', body: { templates: designs, days: 14 } });
      assert.equal(response.status, 201, await response.clone().text());
      const { path, expiresAt } = await response.json() as { path: string; expiresAt: string };
      assert.equal(expiresAt, demoExpiry.toISOString());
      const guest = { user: '' };
      const beforeSettings = await stored('template-demo');
      const beforeStock = (await engine.query('SELECT * FROM vehicles ORDER BY id')).rows;
      const html = await request(path, guest);
      assert.equal(html.status, 200);
      assert.match(await html.text(), /Website designs \| Demo Test Motors/);
      assert.match(html.headers.get('x-robots-tag') ?? '', /noindex/);
      assert.equal(html.headers.get('referrer-policy'), 'no-referrer');
      assert.equal(html.headers.get('x-frame-options'), 'DENY');
      assert.match(html.headers.get('cache-control') ?? '', /no-store/);
      const info = await request(path + '/api/designs', guest);
      assert.equal(info.status, 200);
      assert.deepEqual(await info.json(), { dealerName: 'Demo Test Motors', templates: designs.map(id => {
        const template = WEBSITE_TEMPLATES.find(value => value.id === id)!;
        return { id, name: template.name, description: template.description };
      }) });
      for (const id of designs) {
        const designPath = `${path}/design/${id}`;
        for (const page of ['/', '/stock', `/vehicle/${carIds[2]}`]) {
          assert.equal((await request(designPath + page, guest)).status, 200);
          assert.equal((await request(designPath + page, { ...guest, method: 'HEAD' })).status, 200);
        }
        const settings = await request(designPath + '/api/dealer-settings', guest);
        assert.equal(settings.status, 200);
        assert.equal(GetDealerSettingsResponse.parse(await settings.json()).presentation?.websiteTemplate, id);
        const stock = await request(designPath + '/api/stock', guest);
        assert.equal(stock.status, 200);
        assert.deepEqual(GetStockResponse.parse(await stock.json()).cars.map(car => car.id), [carIds[2]]);
      }
      const selected = path + '/design/regent-lane';
      assert.equal((await request(selected + '/api/demo-logo', guest)).headers.get('content-type'), 'image/png');
      assert.equal((await request(selected + '/api/vehicles/' + carIds[0], guest)).status, 404);
      assert.deepEqual(await (await request(selected + '/api/reservations/payment-readiness', guest)).json(), { enabled: false, mode: null, prepared: false });
      assert.equal((await request(selected + '/api/vehicles/' + carIds[2] + '/mot-history?cacheOnly=false', guest)).status, 200);
      for (const inaccessible of [path + '/design/showroom', path + '/api/dealer-settings', selected + '/api/platform/dealers', selected + '/portal', selected + '/api/enquiries']) {
        assert.equal((await request(inaccessible, guest)).status, 404);
      }
      for (const method of ['POST', 'PATCH', 'PUT', 'OPTIONS']) {
        assert.equal((await request(selected + '/api/reservations/checkout', { ...guest, method })).status, 405);
      }
      assert.equal((await request(path + '/api/designs', { ...guest, host: 'template-alpha.example.test' })).status, 404);
      assert.equal((await request(path + '/api/designs', { ...guest, origin: 'https://untrusted.example.test' })).status, 404);
      assert.equal((await request('/platform/preview/template-demo/template/regent-lane/0', guest)).status, 403);
      const firstTokenCharacter = '/showcase/'.length;
      const tampered = path.slice(0, firstTokenCharacter) + (path[firstTokenCharacter] === 'A' ? 'B' : 'A') + path.slice(firstTokenCharacter + 1);
      assert.equal((await request(tampered, guest)).status, 404);
      assert.equal(privateRequestLogUrl(selected + '/api/stock?q=private'), '/showcase/[private]');
      assert.deepEqual(await stored('template-demo'), beforeSettings);
      assert.deepEqual((await engine.query('SELECT * FROM vehicles ORDER BY id')).rows, beforeStock);
      assert.deepEqual(await history(), []);

      const expired = makeDemoShowcaseLink('template-demo', { templates: ['regent-lane'], days: 1 }, new Date(Date.now() - 1000))!;
      const expiredResponse = await request(expired.path, guest);
      assert.equal(expiredResponse.status, 410);
      const expiredHtml = await expiredResponse.text();
      assert.match(expiredHtml, /This link has expired/);
      assert.ok(!expiredHtml.includes(expired.path));

      await engine.query("UPDATE dealer_demos SET converted_at=now() WHERE dealer_id='template-demo'");
      try {
        assert.equal((await request(path, guest)).status, 404);
        assert.equal((await request(selected + '/api/stock', guest)).status, 404);
        assert.equal((await request('/api/platform/dealers/template-demo/demo-links', { method: 'POST', body: { templates: designs, days: 1 } })).status, 404);
      } finally {
        await engine.query("UPDATE dealer_demos SET converted_at=NULL WHERE dealer_id='template-demo'");
      }
    });
    await context.test('Apply requires review, a supported selection and the settings revision', async () => {
      for (const body of [{ template: 'showroom' }, { template: 'showroom', reviewed: false }, { template: 'unknown', reviewed: true },
        { template: 'showroom', reviewed: true, dealerId: 'template-bravo' }, { template: 'showroom', reviewed: true, presentation: { pageColour: '#ffffff' } }]) {
        assert.equal((await request(statePath, { method: 'PATCH', body, revision: '7' })).status, 400);
      }
      assert.equal((await request(statePath, { method: 'PATCH', body: { template: 'showroom', reviewed: true } })).status, 428);
      assert.equal((await request(statePath, { method: 'PATCH', body: { template: 'showroom', reviewed: true }, revision: 'invalid' })).status, 400);
      assert.deepEqual(await stored(), { config: firstConfig, revision: 7 });
      assert.deepEqual(await history(), []);
    });
    await context.test('Apply changes one dealer and one field while preserving private settings and history', async () => {
      const response = await request(statePath, { method: 'PATCH', body: { template: 'regent-lane', reviewed: true }, revision: '"7"' });
      assert.equal(response.status, 200, await response.clone().text());
      assert.deepEqual(UpdatePlatformDealerWebsiteTemplateResponse.parse(await response.json()), { dealerId: 'template-alpha', currentTemplate: 'regent-lane', revision: 8 });
      assert.equal(response.headers.get('x-settings-revision'), '8');
      const after = await stored();
      assert.equal(after.config.presentation.websiteTemplate, 'regent-lane');
      delete after.config.presentation.websiteTemplate;
      assert.deepEqual(after.config, firstConfig);
      assert.deepEqual(await stored('template-bravo'), { config: secondConfig, revision: 2 });
      const versions = await history();
      assert.deepEqual(versions.map(row => [row.dealer_id, row.revision, row.action]), [['template-alpha', 7, 'initial'], ['template-alpha', 8, 'publish']]);
      assert.equal(versions[0]!.config.presentation.websiteTemplate, undefined);
      assert.equal(versions[1]!.config.presentation.websiteTemplate, 'regent-lane');
      assert.deepEqual(versions[1]!.config.futurePrivateSetting, firstConfig.futurePrivateSetting);
      const publicSettings = await request('/api/dealer-settings', { host: 'template-alpha.example.test' });
      assert.equal(GetDealerSettingsResponse.parse(await publicSettings.json()).presentation?.websiteTemplate, 'regent-lane');
      const oldPreview = await request(previewPath + '/stock');
      assert.equal(oldPreview.status, 409);
      assert.match(oldPreview.headers.get('content-type') ?? '', /text\/html/);
      const oldMarkup = await oldPreview.text();
      assert.match(oldMarkup, /Website settings have changed/);
      assert.match(oldMarkup, /href="\/platform\?dealer=template-alpha&amp;tab=Website"/);
      assert.match(oldMarkup, /Reopen preview/);
    });
    await context.test('a normal settings publication invalidates older reviews without losing either edit', async () => {
      await new PostgresSettingsVersionStore('template-alpha', pool).publish({ config: {}, expectedRevision: 8, actor: 'Fictional staff settings editor',
        validate: async (_input, current) => ({ ...current, hero: { ...(current.hero as object), copy: 'Updated by staff while the template was being reviewed' } }) });
      const before = await stored();
      const versionsBefore = await history();
      const stale = await request(statePath, { method: 'PATCH', body: { template: 'panorama', reviewed: true }, revision: '8' });
      assert.equal(stale.status, 409);
      assert.equal(stale.headers.get('x-settings-revision'), '9');
      assert.equal((await stale.json() as { revision: number }).revision, 9);
      assert.equal((await request('/platform/preview/template-alpha/template/panorama/8/api/dealer-settings')).status, 409);
      assert.deepEqual(await stored(), before);
      assert.deepEqual(await history(), versionsBefore);
      const latest = await request(statePath, { method: 'PATCH', body: { template: 'grand-touring', reviewed: true }, revision: '9' });
      assert.equal(latest.status, 200);
      assert.equal((await stored()).config.hero.copy, 'Updated by staff while the template was being reviewed');
      assert.equal((await stored()).revision, 10);
    });
    await context.test('legacy selections can be restored and expired demos cannot be previewed or changed', async () => {
      const restored = await request(statePath, { method: 'PATCH', body: { template: 'existing', reviewed: true }, revision: '10' });
      assert.equal(restored.status, 200);
      assert.equal((await stored()).config.presentation.websiteTemplate, 'existing');
      await engine.query("UPDATE dealer_demos SET expires_at=now()-interval '1 hour' WHERE dealer_id='template-demo'");
      assert.equal((await request('/platform/preview/template-demo/template/showroom/0/api/dealer-settings')).status, 404);
      assert.equal((await request('/api/platform/dealers/template-demo/website-template')).status, 404);
      assert.equal((await request('/api/platform/dealers/template-demo/website-template', { method: 'PATCH', body: { template: 'showroom', reviewed: true }, revision: '0' })).status, 404);
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await engine.close();
    await rm(directory, { force: true, recursive: true });
  }
});
