// Bind the supplied Prestige HTML templates to the stock feed for this preview.
import { vehicleEquipment } from './equipment.js';
const assets = '/brand/prestige/';
const route = location.pathname.replace(/\/$/, '');
const base = route.match(/^(.*\/(?:template\/prestige-autohaus\/\d+|design\/prestige-autohaus))(?=\/|$)/)?.[1];
const path = base ? route.slice(base.length) || '/' : null;
const query = new URLSearchParams(location.search);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fill = (html, values) => html.replace(/\{\{([^{}]+)\}\}/g, (_, key) => values[key] ?? '');
const slug = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const number = value => value == null ? '—' : Number(value).toLocaleString('en-GB');
const logos = new Set(['bmw', 'ford', 'honda', 'porsche', 'vauxhall', 'volkswagen']);
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function media(value) {
  try {
    const url = new URL(value, location.origin);
    if (url.protocol === 'https:' || url.origin === location.origin) return url.href;
  } catch {}
  return '';
}
function pictures(car) {
  return [...new Set([car.heroImage, ...(car.images || []).map(img => img.url || img)].filter(v => typeof v === 'string' && v).map(media).filter(Boolean))];
}
async function read(url) {
  const response = await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) throw new Error('Showroom unavailable');
  return response.json();
}
function searchRecord(c) {
  return { make: slug(c.make), model: c.model, body: c.bodyType, fueltype: c.fuel,
    gearboxtype: c.transmission, price: c.price, mileage: c.mileage, cc: c.engineCC,
    ulez: c.specifications?.ulezCompliant === true || /\bulez compliant\b/i.test(c.specifications?.description || '') };
}
function matches(c, state) {
  return ['make','model','body','fueltype','gearboxtype'].every(k => !state[k] || state[k] === c[k])
    && (!state.min || (c.price != null && c.price >= +state.min)) && (!state.max || (c.price != null && c.price <= +state.max))
    && (!state['min-engine-size'] || (c.cc != null && c.cc >= +state['min-engine-size']))
    && (!state['max-engine-size'] || (c.cc != null && c.cc <= +state['max-engine-size']))
    && (!state['max-mileage'] || (c.mileage != null && c.mileage <= +state['max-mileage'])) && (!state.ulez || c.ulez);
}
function stockUrl(filters) {
  const params = new URLSearchParams(Object.entries(filters).filter(([, v]) => v && v !== '0'));
  return base + '/stock' + (params.size ? '?' + params : '');
}
function carValues(c) {
  const code = c.sourceExtras?.publicVehicleCode || c.id;
  const pics = pictures(c);
  const make = slug(c.make);
  const spec = c.specifications || {};
  const description = spec.description || c.sourceExtras?.advertDescription || '';
  const fields = [['Engine size', c.engineSize], ['Engine capacity', c.engineCC && number(c.engineCC) + ' cc'], ['Fuel type', c.fuel],
    ['Transmission', c.transmission], ['Body type', c.bodyType], ['Seats', c.seats], ['Doors', c.doors], ['Colour', c.colour]];
  const detailPath = c.sourceExtras?.publicVehicleCode ? '/cars/' + slug(c.make + ' ' + c.model) + '-' + encodeURIComponent(code) : '/vehicle/' + encodeURIComponent(c.id);
  const title = c.title || [c.year, c.make, c.model].filter(Boolean).join(' ');
  const vals = { make: c.make, model: c.model, variant: c.variant || c.trim, make_slug: make,
    title, title_full: [title,c.variant].filter(Boolean).join(' '), year: c.year, id: code, price_raw: c.price,
    price: c.price == null ? 'Price on application' : '£' + number(c.price), mileage: number(c.mileage),
    gearbox: c.transmission, body: c.bodyType, fuel: c.fuel, fuel_lc: slug(c.fuel), engine: c.engineSize,
    mpg: spec.mpgCombined, co2: spec.co2, tax: spec.annualTax, insurance: spec.insuranceGroup, colour: c.colour,
    seats: c.seats, doors: c.doors, photo_count: pics.length, veh_link: base + detailPath,
    car_img: pics[0] || assets + 'img/site/placeholder.svg', make_logo: logos.has(make) ? assets + 'photo/' + make + '-dark.png' : make ? '/brand/car-makes/'+make+'.svg' : '' };
  return { ...Object.fromEntries(Object.entries(vals).map(([k,v]) => [k, esc(v ?? '—')])),
    summary: description.split(/\n+/).filter(Boolean).map(line => '<p>' + esc(line) + '</p>').join(''),
    'list:technical': '<li><h3>Vehicle specification</h3>' + fields.filter(([,v]) => v != null && v !== '').map(([k,v]) => '<div class="spec"><div class="label-inline">' + k + ':</div><div class="field-value">' + esc(v) + '</div></div>').join('') + '</li>' };
}
async function render() {
  if (path == null) throw new Error('Open this design through a dealership preview.');
  const isDetail = /^\/(?:vehicle|s|cars)\//.test(path);
  const code = path.split('/').pop();
  const vehiclePath = path.startsWith('/vehicle/') ? '/vehicles/' + encodeURIComponent(code) : '/vehicles/short/' + encodeURIComponent(code.split('-').pop());
  const [t, settings, inventory, detail] = await Promise.all([read(assets + 'templates.json'), read(base + '/api/dealer-settings'),
    read(base + '/api/stock'), isDetail ? read(base + '/api' + vehiclePath) : null]);
  const car = detail?.car || detail?.vehicle || detail;
  const all = inventory.cars.filter(c => !c.inventoryStatus || ['available', 'reserved'].includes(c.inventoryStatus));
  const makes = [...new Set(all.map(c => c.make).filter(Boolean))].sort().map(name => ({name, slug:slug(name), count:all.filter(c => c.make === name).length}));
  const state = Object.fromEntries(query);
  const stock = all.filter(c => matches(searchRecord(c), state));
  const brand = settings.identity.name;
  const logoValue = settings.presentation?.footerLogoUrl || settings.identity.logoAsset;
  const logo = logoValue ? media(logoValue) : '';
  const part = (file, ctx) => fill(t[file], ctx);
  const card = (file, c) => part(file, carValues(c));
  const ctx = { brand:esc(brand), phone:esc(settings.contact.phone), phone_href:esc((settings.contact.phone || '').replace(/[^+\d]/g,'')),
    whatsapp_url:esc('https://wa.me/' + (settings.contact.whatsapp || '').replace(/\D/g,'')), instagram_url:esc(settings.social?.instagram),
    dealer_logo:esc(logo && new URL(logo).pathname.startsWith('/api/website-assets/') ? base + new URL(logo).pathname : logo),
    addr1:esc(settings.address.street), city:esc(settings.address.city), county:esc(settings.address.region), postcode:esc(settings.address.postcode),
    copyright_year:new Date().getFullYear(), count:stock.length, list_title:esc(state.make ? 'Used ' + (makes.find(m=>m.slug===state.make)?.name || state.make) + ' Cars For Sale' : 'Used Cars For Sale'),
    'list:cards':stock.map(c=>card('stock-card',c)).join(''), 'list:latest-slides':all.map(c=>card('latest-slide',c)).join(''),
    'list:footer-makes':makes.map(m=>'<li><a href="' + esc(stockUrl({make:m.slug})) + '">' + esc(m.name) + '</a></li>').join(''),
    'list:make-logos':makes.filter(m=>logos.has(m.slug)).map(m=>part('make-logo',{make_slug:m.slug, make_logo:assets+'photo/'+m.slug+'.webp',make_link:esc(stockUrl({make:m.slug}))})).join('')
  };
  days.forEach((day,i) => {ctx['hours_'+(i+1)] = esc(settings.hours?.find(h=>h.days === day)?.times || 'Contact us');});
  ctx['partial:nav'] = part('nav',ctx);
  const page = car ? 'vehicle' : path === '/stock' ? 'used-cars' : 'index';
  let equipment;
  if (car) {
    Object.assign(ctx, carValues(car));
    equipment = vehicleEquipment(car);
    ctx['list:features'] = equipment.items.map(item => '<li>' + esc(item) + '</li>').join('');
    for (const [key, file] of [['gallery','gallery-slide'], ['thumbs','gallery-thumb']]) {
      ctx['list:'+key] = pictures(car).map(img=>part(file,{photo:esc(img),title_full:ctx.title_full})).join('');
    }
  }
  const modules = ['hours','phone',...(page==='vehicle' ? ['testdrive','partex'] : page==='index' ? ['partex'] : [])];
  const html = part('chat-icon',ctx) + '<div class="page ' + (page==='index'?'front':'not-front') + '"><div class="wrap">'
    + part('header',ctx) + part(page,ctx) + '</div>' + part('footer',ctx) + '</div>' + modules.map(m=>'<div class="reveal-overlay">' + part('modal-'+m,ctx) + '</div>').join('')
    + part('cookie-banner',ctx) + '<template id="mobileMenuTpl">' + part('nav-menu-mobile',ctx) + '</template>';
  const fragment = document.createElement('template');
  fragment.innerHTML = html;
  const routes = {'index.html':base+'/', 'used-cars.html':base+'/stock', 'sell-your-car.html':base+'/enquire?type=part-exchange',
    'compare.html':stockUrl({compare:'1'}), 'warranty.html':base+'/warranty','contact.html':base+'/contact'};
  for (const tree of [fragment.content, fragment.content.querySelector('#mobileMenuTpl').content]) {
    for (const a of tree.querySelectorAll('a[href]')) {
      const [file,hash] = a.getAttribute('href').split('#');
      const make = file.match(/^used-cars-([a-z0-9-]+)\.html$/)?.[1];
      if (routes[file] || make) a.href = (make ? stockUrl({make}) : routes[file]) + (hash ? '#' + hash : '');
      if (!file && !hash && a.hasAttribute('target')) a.closest('li')?.remove();
    }
    tree.querySelectorAll('a.body-type-link').forEach(a => {a.href=stockUrl({body:a.querySelector('img').alt});});
    tree.querySelectorAll('a[href=""]').forEach(a => a.remove());
  }
  fragment.content.querySelector('#running-costs-calculator')?.remove(); // The feed does not supply verified MPG and annual tax.
  fragment.content.querySelectorAll('.specs-list .field-value').forEach(el => {
    if (el.textContent.trim() === '—') el.closest('li').remove();
  });
  if (!ctx.make_logo) fragment.content.querySelector('img[alt][src=""]')?.remove();
  if (!settings.social?.instagram) fragment.content.querySelectorAll('a.ga-footer').forEach(a=>a.remove());
  const equipmentList = fragment.content.querySelector('#features .vehicle-features');
  if (equipmentList && !equipment.items.length) {
    const message = document.createElement('p');
    message.textContent = 'An equipment list has not been supplied for this vehicle.';
    equipmentList.replaceWith(message);
  } else if (equipmentList && equipment.recordedAt) {
    const note = document.createElement('p');
    const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Europe/London' });
    note.textContent = 'Includes equipment listed in the dealer’s advert checked on ' + date.format(new Date(equipment.recordedAt)) + '.';
    equipmentList.after(note);
  }
  const results = fragment.content.querySelector('#searchResults');
  if (page === 'used-cars' && state.compare) {
    let ids = [];
    try { ids = JSON.parse(localStorage.getItem('prestige-compare:'+base) || '[]'); } catch {}
    for (const item of results.children) if (!ids.includes(item.dataset.vehicleCode)) item.hidden = true;
    results.querySelectorAll('[hidden]').forEach(el=>el.remove());
    fragment.content.querySelector('h1').textContent='Compare Vehicles';
  }
  if (results && !results.children.length) {
    const p = document.createElement('p'); p.textContent = state.compare ? 'You have no vehicles selected for comparison.' : 'No vehicles match this search.';
    results.after(p);
  }
  document.title = (car ? car.title : page==='index' ? 'Used cars in '+settings.address.city : 'Used cars for sale') + ' | ' + brand;
  document.body.className = ({index:'home homepage','used-cars':'vehicle-results usedlisting',vehicle:'vehicle-details addetails'})[page] + ' pop-up';
  const makeBadge = fragment.content.querySelector('.l-node-used-vehicle--full__logo img');
  makeBadge?.addEventListener('error', () => makeBadge.parentElement.remove(), {once: true});
  document.body.replaceChildren(fragment.content);
  window.prestigeSearch = {state, matches, stockUrl, base};
  const data = document.createElement('script'); data.id='stockData'; data.type='application/json';
  data.textContent=JSON.stringify({makes,cars:all.map(searchRecord)});
  document.body.append(data);
  const loadScript = name => new Promise((resolve, reject) => {
    const script = document.createElement('script'); script.src = assets + 'js/' + name;
    script.onload = resolve; script.onerror = reject; document.body.append(script);
  });
  await loadScript('main.js');
  if (car && pictures(car).length) {
    await loadScript('jquery.min.js');
    await Promise.all([loadScript('slick.min.js'), loadScript('jquery.magnific-popup.min.js')]);
    await loadScript('gallery.js');
  }
}
render().catch(() => {
  const main = document.createElement('main');
  main.textContent = 'This showroom page is unavailable. ';
  if (base) { const link = document.createElement('a'); link.href=base+'/stock'; link.textContent='Browse current stock'; main.append(link); }
  document.body.replaceChildren(main);
});
