/* main.js: small vanilla replacement for the original jQuery + Foundation 6 + slick + magnific-popup behaviour.
   Menus (desktop dropdown / mobile accordion drawer), reveal modals, cookie banner, toggles, tabs <-> accordion,
   slick-style sliders, stock sorting / layout / paging, compare list, opening-hours "today" row, running-cost calculator,
   and placeholder form handling. No dependencies. */
(function () {
  document.documentElement.classList.remove('no-js'); document.documentElement.classList.add('js');
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var LARGE = window.matchMedia('(min-width: 75em)');   /* Foundation "large" breakpoint used by the menu (1200px) */
  var MEDIUM = window.matchMedia('(min-width: 48em)');  /* Foundation "medium" (768px): tabs vs accordion, slider modes */

  /* ---------- main menu: dropdown >= 75em, accordion drawer below */
  var menu = $('#main-menu'), desktopUl = menu && $('ul.main-menu', menu), mobileTpl = $('#mobileMenuTpl');
  var mobileUl = null;
  if (mobileTpl) { var d = document.createElement('div'); d.innerHTML = mobileTpl.innerHTML.trim(); mobileUl = d.firstElementChild; }
  var titleBar = $('.title-bar'), icon = $('#menuIcon');
  function setMenuMode() {
    if (!menu || !desktopUl || !mobileUl) return;
    if (LARGE.matches) {
      if (mobileUl.parentNode === menu) menu.replaceChild(desktopUl, mobileUl);
      menu.style.display = ''; menu.classList.remove('is-open'); if (icon) icon.classList.remove('active');
    } else {
      if (desktopUl.parentNode === menu) menu.replaceChild(mobileUl, desktopUl);
      menu.style.display = menu.classList.contains('is-open') ? 'block' : 'none';
    }
  }
  setMenuMode(); LARGE.addEventListener('change', setMenuMode);
  if (titleBar) titleBar.addEventListener('click', function (e) {
    e.preventDefault();
    var open = !menu.classList.contains('is-open');
    menu.classList.toggle('is-open', open); menu.style.display = open ? 'block' : 'none';
    if (icon) icon.classList.toggle('active', open);
    titleBar.setAttribute('aria-expanded', open);
  });
  if (mobileUl) $$('.is-accordion-submenu-parent > a', mobileUl).forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var li = a.parentNode, sub = $('ul', li), open = li.getAttribute('aria-expanded') !== 'true';
      li.setAttribute('aria-expanded', open); sub.style.display = open ? 'block' : 'none'; sub.setAttribute('aria-hidden', !open);
    });
  });
  if (desktopUl) $$('.is-dropdown-submenu-parent', desktopUl).forEach(function (li) {
    var sub = $('.is-dropdown-submenu', li), t;
    li.addEventListener('mouseenter', function () { clearTimeout(t); li.classList.add('is-active'); sub.classList.add('js-dropdown-active'); });
    li.addEventListener('mouseleave', function () { t = setTimeout(function () { li.classList.remove('is-active'); sub.classList.remove('js-dropdown-active'); }, 150); });
    var a = li.firstElementChild; if (a && a.classList.contains('no-link')) a.addEventListener('click', function (e) { e.preventDefault(); });
  });
  $$('a.no-link').forEach(function (a) { if (!a.getAttribute('href')) a.addEventListener('click', function (e) { e.preventDefault(); }); });

  /* ---------- reveal modals (data-open / data-close) */
  function openModal(id) {
    var m = document.getElementById(id); if (!m) return;
    var ov = m.parentNode; ov.style.display = 'block'; m.style.display = 'block'; m.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('is-reveal-open');
  }
  function closeModals() {
    $$('.reveal-overlay').forEach(function (o) { o.style.display = 'none'; var r = $('.reveal', o); if (r) { r.style.display = 'none'; r.setAttribute('aria-hidden', 'true'); } });
    document.documentElement.classList.remove('is-reveal-open');
  }
  document.addEventListener('click', function (e) {
    var o = e.target.closest('[data-open]'); if (o) { e.preventDefault(); closeModals(); openModal(o.getAttribute('data-open')); return; }
    if (e.target.closest('[data-close]')) { e.preventDefault(); closeModals(); return; }
    if (e.target.classList && e.target.classList.contains('reveal-overlay')) closeModals();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModals(); });

  /* ---------- cookie banner (shown until a choice is stored) */
  var ck = $('#cookie-consent-backdrop');
  if (ck) {
    var KEY = 'cookie-consent-choice';
    var stored = null; try { stored = localStorage.getItem(KEY); } catch (e) {}
    ck.style.display = stored ? 'none' : 'flex';
    var choose = function (v) { try { localStorage.setItem(KEY, v); } catch (e) {} ck.style.display = 'none'; };
    var bind = function (id, fn) { var b = document.getElementById(id); if (b) b.addEventListener('click', fn); };
    bind('btn-left', function () { choose('rejected'); });
    bind('btn-right', function () { choose('accepted'); });
    bind('btn-middle', function () { $('#view-main').style.display = 'none'; $('#view-manage').style.display = 'block'; });
    bind('back-button', function () { $('#view-main').style.display = ''; $('#view-manage').style.display = 'none'; });
    $$('#view-manage button').forEach(function (b) { b.addEventListener('click', function () { choose('custom'); }); });
  }

  /* ---------- simple toggles (home "Search" / "Search Manufacturers" headings on mobile) */
  $$('[data-toggle]').forEach(function (h) {
    var id = h.getAttribute('data-toggle'); if (id === 'main-menu' || id === 'menuIcon') return;
    var t = document.getElementById(id); if (!t) return;
    h.addEventListener('click', function (e) { e.preventDefault(); t.classList.toggle('show'); h.setAttribute('aria-expanded', t.classList.contains('show')); });
  });

  /* ---------- vehicle tabs (>= 48em) <-> accordion (< 48em), like Foundation responsive-accordion-tabs */
  var tabsUl = $('#vehicle-info-tabs-accordion');
  if (tabsUl) {
    var box = tabsUl.parentNode, content = $('.tabs-content', box) || tabsUl.nextElementSibling;
    var titles = $$('.tabs-title > a', tabsUl).map(function (a) { return { a: a, panel: document.getElementById(a.getAttribute('href').slice(1)) }; });
    var accUl = document.createElement('ul'); accUl.className = 'accordion'; accUl.id = tabsUl.id;
    var tabsMode = function () {
      if (MEDIUM.matches) {
        if (!tabsUl.parentNode) { box.replaceChild(tabsUl, accUl); box.appendChild(content); }
        titles.forEach(function (t, i) { t.panel.className = 'tabs-panel' + (t.a.parentNode.classList.contains('is-active') ? ' is-active' : ''); t.panel.style.display = ''; content.appendChild(t.panel); });
      } else {
        accUl.innerHTML = '';
        titles.forEach(function (t, i) {
          var li = document.createElement('li'); li.className = 'accordion-item' + (i === 0 ? ' is-active' : '');
          var a = document.createElement('a'); a.className = 'accordion-title'; a.href = '#' + t.panel.id; a.textContent = t.a.textContent;
          t.panel.className = 'accordion-content'; t.panel.style.display = i === 0 ? 'block' : 'none';
          li.appendChild(a); li.appendChild(t.panel); accUl.appendChild(li);
          a.addEventListener('click', function (e) { e.preventDefault(); var open = !li.classList.contains('is-active'); li.classList.toggle('is-active', open); t.panel.style.display = open ? 'block' : 'none'; });
        });
        if (tabsUl.parentNode) { box.replaceChild(accUl, tabsUl); if (content.parentNode) content.parentNode.removeChild(content); }
      }
    };
    titles.forEach(function (t) {
      t.a.addEventListener('click', function (e) {
        e.preventDefault();
        titles.forEach(function (o) { o.a.parentNode.classList.remove('is-active'); o.a.setAttribute('aria-selected', 'false'); o.panel.classList.remove('is-active'); });
        t.a.parentNode.classList.add('is-active'); t.a.setAttribute('aria-selected', 'true'); t.panel.classList.add('is-active');
      });
    });
    tabsMode(); MEDIUM.addEventListener('change', tabsMode);
  }

  /* ---------- slick-style sliders (markup keeps slick's classes so the original CSS applies) */
  var CONF = {   /* settings copied from the original slick calls (custom.js / dist main.js / page config) */
    'slick--home-slider': { lg: 1, sm: 1, arrows: true },
    'slick--logo-search': { lg: 6, sm: 3, arrows: true },
    'slick--body-search': { lg: 6, sm: 2, arrows: true },
    'slick--latest-vehicles-slider-home': { lg: 2, md: 2, sm: 1, arrows: true, auto: 3000 },

  };
  $$('.slick-slider').forEach(function (sl) {
    var conf = null; Object.keys(CONF).forEach(function (k) { if (sl.classList.contains(k)) conf = CONF[k]; });
    if (!conf) return;
    var list = $('.slick-list', sl), track = $('.slick-track', sl), slides = $$('.slick-track > .slick-slide', sl);
    var prev = $('.slick-prev', sl), next = $('.slick-next', sl);
    var idx = 0, timer = null, mode = '';
    function per() { return MEDIUM.matches ? (window.innerWidth >= 1200 ? conf.lg : (conf.md || conf.lg)) : conf.sm; }
    function layout() {
      var vertical = (conf.vertical && !MEDIUM.matches) || (conf.vAlways && window.innerWidth >= 480), n = per(), w = list.clientWidth;
      mode = vertical ? 'v' : (conf.center && MEDIUM.matches ? 'c' : 'h');
      sl.classList.toggle('slick-vertical', vertical);
      if (prev) prev.style.display = vertical ? 'none' : ''; if (next) next.style.display = vertical ? 'none' : '';
      if (mode === 'v') {
        track.style.width = ''; slides.forEach(function (s) { s.style.width = w + 'px'; s.style.cssFloat = 'none'; });
        if (conf.vAlways) { var mh = $('.slick--vehicle-gallery-main .slick-list'); if (mh && mh.offsetHeight) { var each = mh.offsetHeight / n; slides.forEach(function (s) { s.style.height = each + 'px'; s.style.overflow = 'hidden'; }); } }
        var h = 0; slides.slice(0, n).forEach(function (s) { h += s.offsetHeight; }); list.style.height = h + 'px'; idx = 0;
      } else if (mode === 'c') {
        list.style.height = ''; list.style.padding = '0px 50px'; slides.forEach(function (s) { s.style.width = ''; });
        track.style.width = '200000px'; if (idx === 0 && conf.start) idx = conf.start;
      } else {
        list.style.height = ''; list.style.padding = ''; var sw = w / n;
        slides.forEach(function (s) { var cs = getComputedStyle(s), m = (parseFloat(cs.marginLeft) || 0) + (parseFloat(cs.marginRight) || 0); s.style.width = (sw - m) + 'px'; s.style.cssFloat = ''; });
        track.style.width = (sw * slides.length) + 'px';
      }
      go(idx, true);
    }
    function maxIdx() { return mode === 'c' ? slides.length - 1 : Math.max(0, slides.length - per()); }
    function go(i, instant) {
      var m = maxIdx(); if (i > m) i = 0; if (i < 0) i = m; idx = i;
      track.style.transition = instant ? 'none' : 'transform 500ms';
      var x = 0, y = 0;
      if (mode === 'v') { y = -slides.slice(0, i).reduce(function (a, s) { return a + s.offsetHeight; }, 0); }
      else if (mode === 'c') { var s = slides[i]; x = -(s.offsetLeft) + (list.clientWidth - 100 - s.offsetWidth) / 2; }
      else { x = -i * (list.clientWidth / per()); }
      if (conf.fade) {   /* slick fade: slides stacked in place, current one opaque */
        track.style.transform = 'translate3d(0px, 0px, 0px)';
        var fw = list.clientWidth;
        slides.forEach(function (s, k) { s.style.position = 'relative'; s.style.left = (-k * fw) + 'px'; s.style.top = '0px';
          s.style.zIndex = k === i ? 999 : 998; s.style.opacity = k === i ? 1 : 0; s.style.transition = instant ? 'none' : 'opacity 500ms'; });
      } else track.style.transform = 'translate3d(' + x + 'px, ' + y + 'px, 0px)';
      slides.forEach(function (s, k) {
        var on = mode === 'c' ? k === i : (k >= i && k < i + per());
        s.classList.toggle('slick-active', on); s.classList.toggle('slick-current', k === i); s.setAttribute('aria-hidden', !on);
      });
    }
    sl._go = function (i) { go(i); restart(); };
    if (conf.sync) { var other = function () { return $('.' + conf.sync); };
      var _go = go; go = function (i, instant) { _go(i, instant); var o = other(); if (o && o._goSilent && !instant) o._goSilent(idx); };
      sl._goSilent = function (i) { var m = maxIdx(); _go(Math.min(i, m), false); };
      slides.forEach(function (s, k) { s.addEventListener('click', function () { if (sl.classList.contains('slick--vehicle-gallery-thumbs')) { var o = other(); if (o && o._go) o._go(k); } }); });
    }
    if (prev) prev.addEventListener('click', function () { go(idx - 1); restart(); });
    if (next) next.addEventListener('click', function () { go(idx + 1); restart(); });
    function restart() { if (!conf.auto) return; clearInterval(timer); timer = setInterval(function () { go(idx + 1); }, conf.auto); }
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(layout, 120); });
    if (document.readyState === 'complete') layout(); else window.addEventListener('load', layout);
    layout(); restart();
  });

  /* ---------- opening hours: highlight today (day-1 = Monday) */
  var dow = new Date().getDay(); dow = dow === 0 ? 7 : dow;
  $$('.day-' + dow).forEach(function (d) { d.classList.add('opening-day'); });

  /* ---------- compare list (stored in localStorage) */
  var CK = 'prestige-compare:' + window.prestigeSearch.base;
  function getCmp() { try { return JSON.parse(localStorage.getItem(CK) || '[]'); } catch (e) { return []; } }
  function paintCmp() {
    var l = getCmp(); $$('#compare-count').forEach(function (c) { c.textContent = l.length; });
    $$('.compare-button[data-vehid]').forEach(function (b) {
      var on = l.indexOf(b.getAttribute('data-vehid')) > -1; b.classList.toggle('selected', on);
      var i = $('i', b); if (i) { i.classList.toggle('fas', on); i.classList.toggle('far', !on); }
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.compare-button[data-vehid]'); if (!b) return;
    e.preventDefault(); var id = b.getAttribute('data-vehid'), l = getCmp(), k = l.indexOf(id);
    if (k > -1) l.splice(k, 1); else l.push(id);
    try { localStorage.setItem(CK, JSON.stringify(l)); } catch (er) {} paintCmp();
  });
  paintCmp();

  /* ---------- stock list: sort, results per page, rows/grid layout, filter popup */
  var results = $('#searchResults');
  if (results && results.children.length) {
    var cards = $$('#searchResults > li');
    var num = function (li, sel) { var t = ($(sel, li) || {}).textContent || ''; return parseFloat(t.replace(/[^0-9.]/g, '')) || 0; };
    var sortSel = $('#sort-by'), perSel = $('#items-per-page');
    var apply = function () {
      var v = sortSel ? sortSel.value : 'price-desc', key = v.split('-')[0], dir = /asc$/.test(v) ? 1 : -1;
      var get = key === 'price' ? function (li) { return num(li, '.field-name-field-vehicle-price'); }
        : key === 'mileage' ? function (li) { return num(li, '.spec-mileage .field-value'); }
        : key === 'year_built' ? function (li) { return num(li, '.spec-year .field-value'); }
        : function (li) { return cards.indexOf(li); };
      cards.slice().sort(function (a, b) { return (get(a) - get(b)) * dir; }).forEach(function (li) { results.appendChild(li); });
      var n = perSel ? parseInt(perSel.value, 10) : 9999;
      $$('#searchResults > li').forEach(function (li, i) { li.style.display = i < n ? '' : 'none'; });
    };
    if (sortSel) { sortSel.value = 'price-desc'; sortSel.addEventListener('change', apply); }
    if (perSel) { perSel.value = '20'; perSel.addEventListener('change', apply); }
    apply();
    var rows = $('#layoutOptionRowsCustom'), grid = $('#layoutOptionGridCustom');
    var setLayout = function (g) { results.classList.toggle('rows', !g); if (rows) rows.classList.toggle('selected', !g); if (grid) grid.classList.toggle('selected', g); };
    if (rows) rows.addEventListener('click', function (e) { e.preventDefault(); setLayout(false); });
    if (grid) grid.addEventListener('click', function (e) { e.preventDefault(); setLayout(true); });
  }
  var pop = null, searchPanel = null;
  if (pop && searchPanel) {
    pop.addEventListener('click', function (e) { e.preventDefault(); searchPanel.classList.toggle('show'); });
    var cb = $('.close-button', searchPanel); if (cb) cb.addEventListener('click', function (e) { e.preventDefault(); searchPanel.classList.remove('show'); });
  }

  /* ---------- search forms: go to the make's stock page */
  $$('form#searchBox').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var m = $('select[name="make"]', f); var v = m && m.value;
      window.location.href = v ? 'used-cars-' + v + '.html' : 'used-cars.html';
    });
  });

  /* ---------- running cost calculator (vehicle pages) */
  var rcc = $('#vehicle-running-cost-calcuator-form');
  if (rcc) rcc.addEventListener('submit', function (e) {
    e.preventDefault(); e.stopImmediatePropagation();
    var miles = parseFloat($('#rcc_annual_mileage').value) || 0, mpg = parseFloat($('#rcc_mpg').value) || 45, tax = parseFloat($('#rcc_annual_tax').value) || 0;
    var ppl = ($('#rcc_fuel_type').value === 'diesel') ? 1.42 : 1.36; /* sample pence-per-litre values */
    var fuel = miles / mpg * 4.54609 * ppl, year = fuel + tax;
    $('#runningCostsResults').innerHTML = '<div class="running-cost-results"><p><strong>Estimated fuel:</strong> £' + fuel.toFixed(0) + ' a year (£' + (fuel / 12).toFixed(0) + ' a month)</p><p><strong>Road tax:</strong> £' + tax.toFixed(0) +
      ' a year</p><p><strong>Total:</strong> £' + year.toFixed(0) + ' a year (£' + (year / 12).toFixed(0) + ' a month)</p><p class="rcc-note">Sample calculation using placeholder fuel prices.</p></div>';
  }, true);

  /* ---------- placeholder forms (no back end in this static copy) */
  document.addEventListener('submit', function (e) {
    var f = e.target; if (!f.hasAttribute('data-demo-form') || f.id === 'searchBox' || f.classList.contains('searchbox')) return;
    e.preventDefault();
    var msg = f.querySelector('.demo-form-msg');
    if (!msg) { msg = document.createElement('p'); msg.className = 'demo-form-msg'; f.appendChild(msg); }
    msg.textContent = 'This is a test preview. Your enquiry has not been sent.';
  });
  $$('#share-button').forEach(function (b) { b.addEventListener('click', function () { if (navigator.share) navigator.share({ title: document.title, url: location.href }).catch(function () {}); }); });

  /* ---------- Foundation tabs (home "Find a Vehicle / Sell Your Vehicle", opening-hours tabs) */
  $$('ul.tabs').forEach(function (ul) {
    var links = $$('.tabs-title > a', ul); if (!links.length) return;
    links.forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = (a.getAttribute('href') || '').replace(/^.*#/, ''); var panel = id && document.getElementById(id); if (!panel) return;
        e.preventDefault();
        links.forEach(function (o) { o.parentNode.classList.remove('is-active'); o.setAttribute('aria-selected', 'false');
          var p = document.getElementById((o.getAttribute('href') || '').replace(/^.*#/, '')); if (p) { p.classList.remove('is-active'); p.setAttribute('aria-hidden', 'true'); } });
        a.parentNode.classList.add('is-active'); a.setAttribute('aria-selected', 'true'); panel.classList.add('is-active'); panel.setAttribute('aria-hidden', 'false'); window.dispatchEvent(new Event('resize'));
      });
    });
  });
  /* ---------- Foundation accordion (vehicle page Features / Technical Specification) */
  $$('ul.accordion .accordion-title').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault(); var li = a.parentNode, c = $('.accordion-content', li), open = !li.classList.contains('is-active');
      li.classList.toggle('is-active', open); a.setAttribute('aria-expanded', open); if (c) { c.style.display = open ? 'block' : 'none'; c.setAttribute('aria-hidden', !open); }
    });
  });
  /* ---------- stock list filter popup */
  var lsp = $('#listingsSearchPopup'), lsearch = $('.l-search');
  if (lsp && lsearch) {
    lsp.addEventListener('click', function (e) { e.preventDefault(); lsearch.classList.add('open'); });
    var lcb = $('.close-button', lsearch); if (lcb) lcb.addEventListener('click', function (e) { e.preventDefault(); lsearch.classList.remove('open'); });
  }
  /* ---------- home "Search by" Manufacturer / Body Type switch */
  $$('.search-logo-radio input[name=searchLogoSelect]').forEach(function (r) {
    r.addEventListener('change', function () {
      $$('.search-logo-tab').forEach(function (t) { t.hidden = t.getAttribute('data-name') !== r.value; });
      window.dispatchEvent(new Event('resize'));
    });
  });
  /* ---------- footer branch select */
  var fbs = $('#footerBranchSelect');
  if (fbs) fbs.addEventListener('change', function () { $$('.footer-branch-tab').forEach(function (t) { t.hidden = t.getAttribute('data-name') !== fbs.value; }); });
  /* ---------- home welcome text "Read More" */
  $$('#readMore, .read-more-link').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); var v = $('.fr-view.read-more'); if (!v) return;
      var hidden = v.classList.toggle('more-hidden'); a.textContent = hidden ? 'Read More' : 'Read Less'; });
  });
  /* ---------- vehicle searchbox (the original is a React widget): make / model / price dropdowns, live count, submit to the make page */
  var SD = null; try { SD = JSON.parse(($('#stockData') || {}).textContent || 'null'); } catch (e) {}
  $$('form.searchbox').forEach(function (f) {
    if (!SD) return;
    var state = Object.assign({}, window.prestigeSearch.state); delete state.compare;
    var PRICES = [1000, 2000, 3000, 4000, 5000, 7500, 10000, 12500, 15000, 20000, 25000, 30000, 40000, 50000];
    function cars() { return SD.cars.filter(function (c) { return window.prestigeSearch.matches(c, state); }); }
    function paint() {
      var n = cars().length;
      $$('.searchbox__submit-count', f).forEach(function (x) { x.textContent = n; });
      var clr = $('.searchbox__clear-all', f); if (clr) clr.disabled = !Object.keys(state).some(function (k) { return !!state[k]; });
      var mb = $('.searchbox__field--model', f), mbtn = mb && $('button', mb);
      if (mb) { mb.classList.toggle('searchbox__dropdown--disabled', !state.make); if (mbtn) mbtn.disabled = !state.make; }
    }
    function label(field, text) { var b = $('.searchbox__field--' + field + ' .searchbox__dropdown-text', f); if (!b) return;
      if (!b._orig) b._orig = b.innerHTML; b.innerHTML = b._orig; if (text) { var chosen = document.createElement('span'); chosen.className = 'searchbox__dropdown-field-label'; chosen.textContent = text; b.replaceChildren(chosen); } }
    function closeAll() { $$('.sb-list', f).forEach(function (l) { l.parentNode.querySelector('button').setAttribute('aria-expanded', 'false'); l.remove(); }); }
    function open(field, opts, pick) {
      var wrap = $('.searchbox__field--' + field, f); if (!wrap) return; var had = $('.sb-list', wrap); closeAll(); if (had) return;
      var ul = document.createElement('ul'); ul.className = 'sb-list'; ul.setAttribute('role', 'listbox');
      opts.forEach(function (o) { var li = document.createElement('li'); li.setAttribute('role', 'option'); var name = document.createElement('span'); name.textContent = o[1]; li.appendChild(name); if (o[2] != null) { var count = document.createElement('small'); count.textContent = '(' + o[2] + ')'; li.appendChild(count); }
        li.addEventListener('click', function (e) { e.stopPropagation(); pick(o[0], o[1]); closeAll(); paint(); }); ul.appendChild(li); });
      wrap.appendChild(ul); $('button', wrap).setAttribute('aria-expanded', 'true');
    }
    function bind(field, fn) { var b = $('.searchbox__field--' + field + ' button', f); if (b) b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); if (!b.disabled) fn(); }); }
    bind('make', function () { open('make', [['', 'Any make', null]].concat(SD.makes.map(function (m) { return [m.slug, m.name, m.count]; })), function (v, t) { state.make = v; state.model = ''; label('make', v ? t : ''); label('model', ''); }); });
    bind('model', function () { var ms = Object.create(null); SD.cars.forEach(function (c) { if (c.make === state.make) ms[c.model] = (ms[c.model] || 0) + 1; });
      open('model', [['', 'Any model', null]].concat(Object.keys(ms).map(function (m) { return [m, m, ms[m]]; })), function (v, t) { state.model = v; label('model', v ? t : ''); }); });
    var money = function (p) { return '£' + p.toLocaleString('en-GB'); };
    bind('min-price', function () { open('min-price', [[0, 'No min', null]].concat(PRICES.map(function (p) { return [p, money(p), null]; })), function (v, t) { state.min = v; label('min-price', v ? t : ''); }); });
    bind('max-price', function () { open('max-price', [[0, 'No max', null]].concat(PRICES.map(function (p) { return [p, money(p), null]; })), function (v, t) { state.max = v; label('max-price', v ? t : ''); }); });
    var fields = ['body', 'fueltype', 'gearboxtype', 'min-engine-size', 'max-engine-size', 'max-mileage'];
    function optionText(field, value) {
      if (field.includes('engine-size')) return (Number(value) / 1000).toLocaleString('en-GB') + 'L';
      if (field === 'max-mileage') return Number(value).toLocaleString('en-GB') + ' miles';
      return value;
    }
    fields.forEach(function (field) {
      bind(field, function () {
        var values = field.includes('engine-size') ? [1000, 1200, 1400, 1600, 1800, 2000, 2500, 3000, 4000, 5000] :
          field === 'max-mileage' ? [10000, 25000, 50000, 75000, 100000, 150000, 200000] :
          Array.from(new Set(SD.cars.map(function (car) { return car[field]; }).filter(Boolean))).sort();
        open(field, [['', 'Any', null]].concat(values.map(function (v) { return [v, optionText(field, v), null]; })),
          function (v, t) { state[field] = v; label(field, v ? t : ''); });
      });
      if (state[field]) label(field, optionText(field, state[field]));
    });
    var ulez = $('.searchbox__field--ulez input', f);
    if (ulez) { ulez.checked = !!state.ulez; ulez.addEventListener('change', function () { state.ulez = ulez.checked ? '1' : ''; paint(); }); }
    if (state.make) label('make', (SD.makes.find(function (m) { return m.slug === state.make; }) || {}).name || state.make);
    if (state.model) label('model', state.model);
    if (state.min) label('min-price', money(Number(state.min)));
    if (state.max) label('max-price', money(Number(state.max)));
    var clr = $('.searchbox__clear-all', f); if (clr) clr.addEventListener('click', function (e) {
      e.preventDefault(); state = {}; if (ulez) ulez.checked = false;
      ['make', 'model', 'min-price', 'max-price'].concat(fields).forEach(function (k) { label(k, ''); }); paint();
    });
    document.addEventListener('click', function (e) { if (!f.contains(e.target)) closeAll(); });
    f.addEventListener('submit', function (e) { e.preventDefault(); e.stopImmediatePropagation(); window.location.href = window.prestigeSearch.stockUrl(state); }, true);
    paint();
  });
  document.addEventListener('change', function (e) { if (e.target && e.target.type === 'radio') setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 0); });

})();
