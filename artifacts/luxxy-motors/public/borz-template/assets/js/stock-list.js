/* Stock list: make chips, quick filters, sort, pagination, mobile filter drawer. */
window.BORZ_READY.then(function ({ stockUnavailable }) {
  const { STOCK, card, title, html, updateCounts, keepTabInside } = window.SITE;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const PER = 12, params = new URLSearchParams(location.search);
  const state = {
    make: params.get('make') || '', q: params.get('q') || '', body: params.get('bodyType') || params.get('body') || '',
    fuel: params.get('fuel') || '', gear: params.get('transmission') || params.get('gear') || '',
    max: Number(params.get('maxPrice') || params.get('max')) || 0, sort: 'new', page: 1,
  };

  const validBudget = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 0;
  state.max = validBudget(state.max);
  const budgetOptions = [5000, 7500, 10000, 15000, 20000, 30000, 50000];
  if (state.max && !budgetOptions.includes(state.max)) budgetOptions.push(state.max);
  for (const select of $$('[data-filter="max"]')) {
    for (const limit of budgetOptions.sort((a, b) => a - b)) {
      select.add(new Option('Up to £' + limit.toLocaleString('en-GB'), String(limit)));
    }
  }
  function setBudget(value) {
    state.max = validBudget(value);
    const url = new URL(location.href);
    url.searchParams.delete('maxPrice');
    if (state.max) url.searchParams.set('max', String(state.max));
    else url.searchParams.delete('max');
    history.replaceState(history.state, '', url);
  }

  function chips() {
    const counts = Object.create(null); STOCK.forEach(v => { if (v.make) counts[v.make] = (counts[v.make] || 0) + 1; });
    $('[data-chips]').innerHTML = `<button class="chip${state.make ? '' : ' is-active'}" data-make="">All makes <b>${STOCK.length}</b></button>` +
      Object.keys(counts).sort().map(m => `<button class="chip${state.make === m ? ' is-active' : ''}" data-make="${html(m)}">${window.makeLogo && window.makeLogo(m) ? `<span class="chip-logo" aria-hidden="true" style="-webkit-mask-image:url(${window.makeLogo(m)});mask-image:url(${window.makeLogo(m)})"></span>` : ''}${html(m)} <b>${counts[m]}</b></button>`).join('');
  }
  const filterFields = { body: 'body', fuel: 'fuel', gear: 'gear' };
  for (const [key, field] of Object.entries(filterFields)) {
    const values = [...new Set(STOCK.map(car => car[field]).filter(Boolean))].sort();
    $$('select[data-filter="' + key + '"]').forEach(select => {
      const label = select.options[0]?.textContent || key;
      select.replaceChildren(new Option(label, ''), ...values.map(value => new Option(value, value)));
    });
  }
  const compareNumber = (field, descending = false) => (a, b) => {
    if (a[field] === null) return b[field] === null ? 0 : 1;
    if (b[field] === null) return -1;
    return descending ? b[field] - a[field] : a[field] - b[field];
  };
  const sorters = {
    pl: compareNumber('price'),
    ph: compareNumber('price', true),
    ml: compareNumber('miles'),
    yn: compareNumber('year', true),
    new: (a, b) => b.listedAt.localeCompare(a.listedAt),
  };
  const includes = (query, value) => !query || String(value).toLowerCase() === query.toLowerCase();
  function results() {
    const q = state.q.trim().toLowerCase();
    return STOCK.filter(v => includes(state.make, v.make) && includes(state.body, v.body) && includes(state.fuel, v.fuel)
      && includes(state.gear, v.gear) && (!state.max || v.price !== null && v.price <= state.max)
      && (!q || [title(v), v.deriv, v.registration, v.fuel, v.gear].join(' ').toLowerCase().includes(q))
    ).sort(sorters[state.sort] || sorters.new);
  }
  function render() {
    chips();
    const r = results(), pages = Math.max(1, Math.ceil(r.length / PER));
    state.page = Math.min(state.page, pages);
    $('[data-grid]').innerHTML = r.slice((state.page - 1) * PER, state.page * PER).map(card).join('');
    const empty = $('[data-empty]');
    empty.hidden = r.length > 0;
    if (stockUnavailable) {
      empty.replaceChildren();
      const error = document.createElement('p');
      error.textContent = 'We could not load the stock. Please try again.';
      empty.append(error);
    }
    $('[data-result-text]').innerHTML = r.length ? `<strong>${r.length}</strong> cars match` : stockUnavailable ? 'Stock unavailable' : 'No cars match';
    $$('[data-result-count]').forEach(el => el.textContent = r.length);
    $('[data-pages]').innerHTML = pages > 1 ? Array.from({ length: pages }, (_, i) => `<button class="${i + 1 === state.page ? 'is-active' : ''}" data-page="${i + 1}">${i + 1}</button>`).join('') : '';
    $$('[data-filter]').forEach(el => { const k = el.dataset.filter; if (el.value !== String(state[k] || '')) el.value = state[k] || ''; });
    updateCounts();
  }
  const drawer = $('[data-fdrawer]');
  const drawerOpener = $('[data-open-filters]');
  const drawerClose = $('[data-close-filters]', drawer);
  const scrim = $('[data-scrim]');
  const drawerControls = $$('button, input, select', drawer);
  const mobile = matchMedia('(max-width: 979px)');
  drawer.id = 'borz-stock-filters';
  drawer.inert = true;
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-modal', 'true');
  drawer.setAttribute('aria-hidden', 'true');
  drawerOpener.setAttribute('aria-controls', drawer.id);
  drawerOpener.setAttribute('aria-expanded', 'false');
  function toggleDrawer(open) {
    if (drawer.inert === !open) return;
    drawer.inert = !open;
    drawer.classList.toggle('is-open', open);
    scrim.classList.toggle('is-open', open);
    document.body.classList.toggle('borz-modal-open', open);
    drawerOpener.setAttribute('aria-expanded', String(open));
    if (open) {
      drawer.removeAttribute('aria-hidden');
      drawerClose.focus({ preventScroll: true });
    } else {
      (mobile.matches ? drawerOpener : $('[data-sort]')).focus({ preventScroll: true });
      drawer.setAttribute('aria-hidden', 'true');
    }
  }
  mobile.addEventListener('change', () => {
    if (!mobile.matches) toggleDrawer(false);
  });
  document.addEventListener('keydown', event => {
    if (drawer.inert || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      toggleDrawer(false);
    } else {
      keepTabInside(event, drawerControls);
    }
  });
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-make]'); if (c) { state.make = c.dataset.make; state.page = 1; render(); }
    const p = e.target.closest('[data-page]'); if (p) { state.page = +p.dataset.page; render(); scrollTo({ top: 0, behavior: 'smooth' }); }
    if (e.target.closest('[data-reset]')) { Object.assign(state, { make: '', q: '', body: '', fuel: '', gear: '', page: 1 }); setBudget(0); render(); }
    if (e.target.closest('[data-open-filters]')) toggleDrawer(true);
    if (e.target.closest('[data-close-filters]') || e.target.matches('[data-scrim]')) toggleDrawer(false);
  });
  document.addEventListener('input', e => { const k = e.target.dataset.filter; if (!k) return;
    if (k === 'max') setBudget(e.target.value);
    else state[k] = e.target.value;
    state.page = 1;
    render(); });
  $('[data-sort]').addEventListener('change', e => { state.sort = e.target.value; render(); });
  render();
});
