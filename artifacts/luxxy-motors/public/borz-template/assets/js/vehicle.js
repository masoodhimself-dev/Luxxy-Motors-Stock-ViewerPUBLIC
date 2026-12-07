/* Vehicle detail using the selected dealership’s public vehicle endpoint. */
window.BORZ_READY.then(function ({ vehicle, settings, publicFeatures }) {
  const { STOCK, card, price, html, title, route, I, updateCounts, vehicleHref, keepTabInside } = window.SITE;
  const $ = (selector) => document.querySelector(selector);
  if (!vehicle) {
    const main = $('main') || $('[data-gallery]')?.closest('section');
    if (main) main.innerHTML = `<section class="sec white"><div class="shell"><h1>Vehicle unavailable</h1><a class="btn" href="${html(route('/stock'))}">Browse current stock</a></div></section>`;
    return;
  }

  const v = vehicle;
  const name = title(v);
  const data = key => document.querySelector(`[data-v="${key}"]`);
  const set = (key, value) => {
    const element = data(key);
    if (element) element.textContent = value ?? '';
  };
  const setMarkup = (key, markup) => {
    const element = data(key);
    if (element) element.innerHTML = markup;
  };
  const mileage = v.miles === null ? '' : v.miles.toLocaleString('en-GB') + ' miles';
  document.title = `${name} | ${document.title.split('|').pop().trim()}`;
  set('crumb', name);
  set('kicker', [v.tag, v.year, v.body].filter(Boolean).join(' · '));
  set('title', name);
  set('deriv', v.deriv);
  set('price', price(v));
  // Reuse only positive facts supplied for this particular vehicle. Keep anything
  // ambiguous in the full description with its original context.
  const uncertain = /\b(no|not|without|missing|needs?|requires?|faulty|fault|broken|intermittent|optional|unconfirmed|unverified|unknown|unavailable|inoperative|if fitted|doesn['’]?t|isn['’]?t|previously|advertised in error)\b/i;
  const clauses = v.description.split(/[.!?\n]+/).filter(sentence => !uncertain.test(sentence))
    .flatMap(sentence => sentence.split(/[,;]|\s+and\s+/i))
    .map(clause => clause.trim().replace(/^.*?\b(?:comes with|equipped with|fitted with)\s+/i, ''));
  const evidence = [v.serviceHistory, ...v.features, ...clauses].filter(value => value && !uncertain.test(value));
  const highlights = new Set();
  const months = 'January|February|March|April|May|June|July|August|September|October|November|December';
  const mot = new RegExp('\\bMOT (?:until |expires? |expiry |valid until )?((?:' + months + ') 20\\d{2})$', 'i');
  for (const item of evidence) {
    const date = item.match(mot)?.[1];
    if (date) {
      const expiry = new Date('1 ' + date + ' 12:00:00 UTC');
      expiry.setUTCMonth(expiry.getUTCMonth() + 1, 1);
      if (expiry > new Date()) { highlights.add('MOT until ' + date); break; }
    }
  }
  const service = evidence.find(value => /^(?:full|partial|part|main dealer|manufacturer) service history(?: \([^()]+\))?$/i.test(value));
  if (service) highlights.add(service.charAt(0).toUpperCase() + service.slice(1));
  const keys = evidence.find(value => /^(?:[1-3]|one|two|three) (?:remote )?keys?$/i.test(value));
  if (keys) highlights.add(keys.charAt(0).toUpperCase() + keys.slice(1));
  const usefulEquipment = /^(?:(?:front (?:and|&) rear |front |rear )?parking sensors?|(?:rear.view|reversing|360.degree) camera|heated (?:leather |front )?seats?|panoramic (?:glass )?roof|apple carplay|android auto|adaptive cruise control)$/i;
  for (const item of evidence.filter(value => usefulEquipment.test(value))) {
    highlights.add(item.charAt(0).toUpperCase() + item.slice(1));
  }
  if (v.owners > 0) highlights.add(v.owners + (v.owners === 1 ? ' owner' : ' owners'));
  if (v.seats > 0) highlights.add(v.seats + ' seats');
  if (v.doors > 0) highlights.add(v.doors + ' doors');
  if (v.engine) highlights.add(v.engine + ' engine');
  const list = data('highlights');
  for (const fact of [...highlights].slice(0, 4)) {
    const item = document.createElement('li');
    item.textContent = fact;
    list.append(item);
  }
  list.hidden = !list.childElementCount;

  const facts = [[I.cal, v.year], [I.gauge, mileage], [I.fuel, v.fuel], [I.gear, v.gear]];
  setMarkup('quick', facts.filter(([, value]) => value !== null && value !== '').map(([icon, value]) => `<li>${icon}${html(value)}</li>`).join(''));
  const specs = {
    Year: v.year, Registration: v.registration, Mileage: mileage, Fuel: v.fuel, Gearbox: v.gear,
    'Body type': v.body, Engine: v.engine, Colour: v.colour, Doors: v.doors, Seats: v.seats,
    Owners: v.owners, 'Write-off category': v.writeOffCategory,
  };
  setMarkup('specs', Object.entries(specs).filter(([, value]) => value !== null && value !== '').map(([key, value]) => `<div><dt>${html(key)}</dt><dd>${html(value)}</dd></div>`).join(''));
  if (v.description) {
    setMarkup('desc', v.description.split(/\n+/).filter(Boolean).map(paragraph => `<p>${html(paragraph)}</p>`).join(''));
  } else {
    data('desc')?.closest('.vd-block')?.remove();
  }
  if (v.features.length) {
    setMarkup('features', v.features.map(feature => `<li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>${html(feature)}</li>`).join(''));
  } else {
    data('features')?.closest('.vd-block')?.remove();
  }

  const save = $('[data-save]');
  const compare = $('[data-compare]');
  if (save) save.dataset.saveId = v.id;
  if (compare) compare.dataset.cmpId = v.id;
  const readOnly = window.BORZ_CONFIG.readOnly;
  const features = publicFeatures?.features || {};
  const canEnquire = readOnly || features.publicEnquiries === true;
  const canExchange = canEnquire && (readOnly || features.partExchange === true) && settings?.partExchange?.enabled !== false;
  const enquiryHref = type => route((readOnly ? '/contact?' : '/enquire?') + new URLSearchParams({ type, vehicleId: v.id }).toString());
  document.querySelectorAll('[data-borz-enquiry]').forEach(anchor => {
    const type = anchor.dataset.borzEnquiry;
    if (type === 'viewing' && (v.tag === 'Reserved' || settings?.testDriveBooking?.enabled === false || !canEnquire)) {
      if (anchor.closest('.vd-mobile-bar')) {
        anchor.textContent = canEnquire ? 'Ask about availability' : 'Contact us';
        anchor.href = canEnquire ? enquiryHref('general') : route('/contact');
        anchor.hidden = false;
      } else anchor.remove();
    } else {
      anchor.hidden = false;
      if (type === 'general' && v.tag === 'Reserved') anchor.textContent = 'Ask about availability';
      anchor.href = canEnquire ? enquiryHref(type) : route('/contact');
    }
  });
  if (!readOnly) {
    const listing = new URL(vehicleHref(v), window.BORZ_CONFIG.canonicalOrigin || location.origin);
    const advertisedPrice = price(v);
    const subject = advertisedPrice === 'Ask for price' ? name : advertisedPrice + ' ' + name;
    const message = 'Hi, is the ' + subject + ' still available?\n' + listing.href;
    for (const link of document.querySelectorAll('[data-borz-href="whatsapp"][href]')) {
      const chat = new URL(link.href);
      if (chat.origin !== 'https://wa.me') continue;
      chat.searchParams.set('text', message);
      link.href = chat.href;
    }
  }
  const plateForm = $('.vd-body form.plate-form');
  if (plateForm) {
    if (!canExchange) {
      plateForm.closest('.vd-block')?.remove();
    } else {
      const target = plateForm.elements.namedItem('vehicleId');
      target.value = v.id;
      target.disabled = false;
    }
  }

  const main = $('[data-g-main]');
  const count = $('[data-g-count]');
  const thumbs = $('[data-thumbs]');
  const fullscreen = $('[data-g-full]');
  const previous = $('[data-g-prev]');
  const next = $('[data-g-next]');
  const lightbox = $('[data-lightbox]');
  const lightboxImage = $('[data-lb-img]');
  const lightboxPrevious = $('[data-lb-prev]');
  const lightboxNext = $('[data-lb-next]');
  const imgs = v.images;
  if (!imgs.length) {
    const notice = document.createElement('small');
    notice.className = 'g-count';
    notice.textContent = 'No photos available';
    main.replaceWith(notice);
    for (const element of [count, previous, next, fullscreen, thumbs]) element.remove();
  } else {
    let current = 0;
    thumbs.innerHTML = imgs.map((src, index) => `<button data-i="${index}" aria-label="Photo ${index + 1}"><img src="${html(src)}" alt="" loading="lazy"></button>`).join('');
    thumbs.setAttribute('role', 'group');
    thumbs.setAttribute('aria-label', 'Vehicle photo thumbnails');
    const photoButtons = [...thumbs.children];
    const close = $('[data-lb-close]');
    const lightboxControls = imgs.length > 1 ? [close, lightboxPrevious, lightboxNext] : [close];
    lightbox.id = 'borz-vehicle-photos';
    lightbox.setAttribute('role', 'dialog');
    lightbox.setAttribute('aria-modal', 'true');
    lightbox.setAttribute('aria-label', 'Vehicle photos');
    fullscreen.setAttribute('aria-controls', lightbox.id);
    fullscreen.setAttribute('aria-haspopup', 'dialog');
    close.setAttribute('aria-label', 'Close photo gallery');
    lightboxPrevious.setAttribute('aria-label', 'Previous photo');
    lightboxNext.setAttribute('aria-label', 'Next photo');
    function show(index) {
      current = (index + imgs.length) % imgs.length;
      main.src = imgs[current];
      main.alt = `${name}, photo ${current + 1}`;
      count.textContent = `${current + 1} / ${imgs.length}`;
      photoButtons.forEach((button, position) => {
        button.classList.toggle('is-active', position === current);
        button.setAttribute('aria-pressed', String(position === current));
        button.tabIndex = position === current ? 0 : -1;
      });
      if (thumbs.clientWidth < thumbs.scrollWidth) {
        const strip = thumbs.getBoundingClientRect();
        const selected = photoButtons[current].getBoundingClientRect();
        if (selected.left < strip.left) thumbs.scrollLeft += selected.left - strip.left;
        if (selected.right > strip.right) thumbs.scrollLeft += selected.right - strip.right;
      }
      if (lightbox.classList.contains('open')) {
        lightboxImage.src = imgs[current];
        lightboxImage.alt = main.alt;
      }
    }
    thumbs.addEventListener('click', event => {
      const button = event.target.closest('[data-i]');
      if (button) show(Number(button.dataset.i));
    });
    thumbs.addEventListener('keydown', event => {
      const positions = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: imgs.length - 1 };
      if (!Object.hasOwn(positions, event.key)) return;
      event.preventDefault();
      show(positions[event.key]);
      photoButtons[current].focus({ preventScroll: true });
    });
    const closeLightbox = () => {
      lightbox.classList.remove('open');
      document.body.classList.remove('borz-modal-open');
      fullscreen.focus({ preventScroll: true });
    };
    fullscreen.onclick = () => {
      lightbox.classList.add('open');
      document.body.classList.add('borz-modal-open');
      show(current);
      close.focus({ preventScroll: true });
    };
    close.onclick = closeLightbox;
    if (imgs.length > 1) {
      previous.onclick = lightboxPrevious.onclick = () => show(current - 1);
      next.onclick = lightboxNext.onclick = () => show(current + 1);
      let startX = null;
      main.addEventListener('touchstart', event => { startX = event.touches[0].clientX; }, { passive: true });
      main.addEventListener('touchend', event => {
        if (startX === null) return;
        const difference = event.changedTouches[0].clientX - startX;
        if (Math.abs(difference) > 40) show(current + (difference < 0 ? 1 : -1));
        startX = null;
      });
    } else {
      for (const element of [previous, next, lightboxPrevious, lightboxNext, thumbs]) element.remove();
    }
    document.addEventListener('keydown', event => {
      if (!lightbox.classList.contains('open') || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeLightbox();
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        show(current + (event.key === 'ArrowLeft' ? -1 : 1));
      } else {
        keepTabInside(event, lightboxControls);
      }
    });
    show(0);
  }

  const remaining = STOCK.filter(car => car.id !== v.id);
  const similar = remaining.filter(car => (v.body && car.body === v.body) || (v.make && car.make === v.make));
  const recommendations = [...new Set([...similar, ...remaining])].slice(0, 4);
  const similarGrid = $('[data-similar]');
  similarGrid.innerHTML = recommendations.map(card).join('');
  if (!recommendations.length) similarGrid.closest('section').hidden = true;
  $('[data-borz-vehicle-body]').hidden = false;
  updateCounts();
});
