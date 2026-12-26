// Fortale 1 BHK v3. One action: WhatsApp ping.
(() => {
  const body = document.body;

  // ---- tracking: dataLayer + Google Ads (gtag AW-18642098531, labels come from <body data-*-conversion>) ----
  const sendConversion = (sendTo, done) => {
    if (!sendTo || typeof window.gtag !== 'function') { if (done) done(); return; }
    const params = { send_to: sendTo, transport_type: 'beacon', event_timeout: 2000 };
    if (done) params.event_callback = done;
    window.gtag('event', 'conversion', params);
  };

  // page visit: one Google Ads conversion event per page load (secondary action -> reporting only, not bidding)
  sendConversion(body.dataset.visitConversion);

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-whatsapp]');
    if (!link) return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: 'whatsapp_click',
      campaign_code: link.dataset.campaign || body.dataset.campaign,
      placement: link.dataset.whatsapp,
      intent: link.dataset.intent || 'availability',
    });
    // GA4: "whatsapp_click" key event, sent only to this page's stream (beacon, so it survives leaving for WhatsApp)
    const ga4 = body.dataset.ga4;
    if (ga4 && typeof window.gtag === 'function') {
      window.gtag('event', 'whatsapp_click', {
        send_to: ga4,
        campaign_code: link.dataset.campaign || body.dataset.campaign,
        placement: link.dataset.whatsapp,
        intent: link.dataset.intent || 'availability',
        transport_type: 'beacon',
      });
    }
    // any WhatsApp CTA click is a Google Ads conversion. Send the beacon first, then leave for WhatsApp;
    // if the tag is blocked or slow the visitor still leaves within 700 ms. New-tab / modified clicks: tag only.
    const waConv = body.dataset.waConversion;
    const plainClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && !link.target;
    if (!waConv || !plainClick) return;
    let left = false;
    const go = () => { if (left) return; left = true; window.location.href = link.href; };
    event.preventDefault();
    sendConversion(waConv, go);
    window.setTimeout(go, 700);
  });

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');

  // local preview (python tools/serve.py): the 1 BHK / Studio switch hops between /1bhk-v3/ and /studio-v3/;
  // in production the markup links to the two live domains instead
  if (['localhost', '127.0.0.1', ''].includes(location.hostname)) {
    document.querySelectorAll('[data-preview-href]').forEach((a) => { a.setAttribute('href', a.dataset.previewHref); });
  }

  // ---- drag to scroll with a mouse (touch keeps native swipe; keyboard keeps arrow keys) ----
  const dragScroll = (el, onStart) => {
    let down = false; let moved = false; let startX = 0; let startLeft = 0;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('video, button, a')) return;
      down = true; moved = false; startX = e.clientX; startLeft = el.scrollLeft;
      if (onStart) onStart();
    });
    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 4) { moved = true; el.classList.add('dragging'); }
      if (moved) { el.scrollLeft = startLeft - dx; e.preventDefault(); }
    });
    const end = () => {
      if (!down) return;
      down = false;
      if (moved) requestAnimationFrame(() => el.classList.remove('dragging')); // snap re-engages on release
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    el.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    el.addEventListener('dragstart', (e) => e.preventDefault());
  };

  // ---- hero fact cards: detail panels (hover/focus on desktop, tap on touch; one open at a time) ----
  const facts = Array.from(document.querySelectorAll('.fact'));
  if (facts.length) {
    let y0 = window.scrollY;
    const setOpen = (fact, open) => {
      if (open) y0 = window.scrollY;
      fact.classList.toggle('open', open);
      fact.querySelector('.fact-btn').setAttribute('aria-expanded', String(open));
    };
    const closeAll = (except) => facts.forEach((f) => { if (f !== except) setOpen(f, false); });
    facts.forEach((fact) => {
      const btn = fact.querySelector('.fact-btn');
      let timer; let openedAt = 0;
      const openNow = () => {
        clearTimeout(timer); closeAll(fact);
        if (!fact.classList.contains('open')) { openedAt = Date.now(); setOpen(fact, true); }
      };
      btn.addEventListener('click', () => {
        // the press that just opened it (hover or finger down) must not toggle it shut again
        if (Date.now() - openedAt < 700) return;
        const open = !fact.classList.contains('open');
        closeAll(fact);
        setOpen(fact, open);
      });
      // mouse/pen: open on hover at any screen width; touch: open the moment a finger lands (no tap-and-release wait)
      fact.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') openNow(); });
      fact.addEventListener('pointerleave', (e) => {
        if (e.pointerType !== 'touch') timer = setTimeout(() => setOpen(fact, false), 150);
      });
      btn.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') openNow(); });
      fact.addEventListener('focusout', (e) => { if (!fact.contains(e.relatedTarget)) setOpen(fact, false); });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = facts.find((f) => f.classList.contains('open'));
      if (open) { setOpen(open, false); open.querySelector('.fact-btn').focus(); }
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.fact')) closeAll(); });
    window.addEventListener('scroll', () => {
      if (Math.abs(window.scrollY - y0) > 60) { closeAll(); y0 = window.scrollY; }
    }, { passive: true });
  }

  // ---- comparison table on phones: Fortale vs one choice (buttons or sideways swipe) ----
  const cmpWrap = document.querySelector('.cmp-wrap[data-vs]');
  const cmpBtns = Array.from(document.querySelectorAll('.cmp-switch [data-vs]'));
  if (cmpWrap && cmpBtns.length) {
    const order = cmpBtns.map((b) => b.dataset.vs);
    const pick = (vs) => {
      if (cmpWrap.dataset.vs === vs) return;
      cmpWrap.dataset.vs = vs;
      cmpBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.vs === vs)));
      cmpWrap.classList.remove('swap'); void cmpWrap.offsetWidth; cmpWrap.classList.add('swap');
    };
    cmpBtns.forEach((b) => b.addEventListener('click', () => pick(b.dataset.vs)));
    let x0 = null; let y0s = 0;
    cmpWrap.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0s = e.touches[0].clientY; }, { passive: true });
    cmpWrap.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0; const dy = e.changedTouches[0].clientY - y0s;
      x0 = null;
      if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx)) return;
      const i = order.indexOf(cmpWrap.dataset.vs) + (dx < 0 ? 1 : -1);
      if (i >= 0 && i < order.length) pick(order[i]);
    }, { passive: true });
  }

  // ---- photo rail: drag, arrow buttons, edge fade ----
  const rail = document.querySelector('.rail');
  if (rail) {
    const wrap = rail.parentElement;
    const prev = document.querySelector('[data-rail="prev"]');
    const next = document.querySelector('[data-rail="next"]');
    const edges = () => {
      const atStart = rail.scrollLeft <= 2;
      const atEnd = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 2;
      wrap.classList.toggle('at-start', atStart);
      wrap.classList.toggle('at-end', atEnd);
      if (prev) prev.disabled = atStart;
      if (next) next.disabled = atEnd;
    };
    const step = () => (rail.firstElementChild.getBoundingClientRect().width + 14) * 2;
    if (prev) prev.addEventListener('click', () => rail.scrollBy({ left: -step(), behavior: reduceMotion ? 'auto' : 'smooth' }));
    if (next) next.addEventListener('click', () => rail.scrollBy({ left: step(), behavior: reduceMotion ? 'auto' : 'smooth' }));
    rail.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges);
    dragScroll(rail);
    edges();
  }

  // ---- review bar: native horizontal scroll (swipe/keyboard), gentle auto-advance ----
  const viewport = document.querySelector('.rv-viewport');
  const track = document.querySelector('.rv-track');
  const toggle = document.querySelector('[data-rv="toggle"]');
  if (viewport && track && toggle) {
    // clone the set once for a seamless loop; clones are hidden from AT and keyboard
    const originals = Array.from(track.children);
    originals.forEach((card) => {
      const clone = card.cloneNode(true);
      clone.setAttribute('aria-hidden', 'true');
      clone.setAttribute('inert', '');
      clone.querySelectorAll('a, button, [tabindex]').forEach((el) => el.setAttribute('tabindex', '-1'));
      track.appendChild(clone);
    });
    const setWidth = () => originals.reduce((w, c) => w + c.getBoundingClientRect().width, 0)
      + parseFloat(getComputedStyle(track).columnGap || 0) * originals.length;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let playing = !reduce;
    let hover = false;
    let last = 0;
    const SPEED = 0.035; // px per ms (~35 px/s)

    const paint = () => {
      toggle.setAttribute('aria-pressed', String(!playing));
      toggle.setAttribute('aria-label', playing ? 'Pause reviews' : 'Play reviews');
      toggle.querySelector('use').setAttribute('href', playing ? '#i-pause' : '#i-play');
    };
    const tick = (t) => {
      const dt = last ? Math.min(t - last, 64) : 0;
      last = t;
      if (playing && !hover && !document.hidden) {
        viewport.scrollLeft += SPEED * dt;
        const w = setWidth();
        if (viewport.scrollLeft >= w) viewport.scrollLeft -= w;
      }
      requestAnimationFrame(tick);
    };
    const stop = () => { playing = false; paint(); };

    toggle.addEventListener('click', () => { playing = !playing; paint(); });
    document.querySelectorAll('[data-rv="prev"], [data-rv="next"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stop();
        const card = track.firstElementChild.getBoundingClientRect().width + 16;
        viewport.scrollBy({ left: btn.dataset.rv === 'next' ? card : -card, behavior: reduce ? 'auto' : 'smooth' });
      });
    });
    viewport.addEventListener('mouseenter', () => { hover = true; });
    viewport.addEventListener('mouseleave', () => { hover = false; });
    viewport.addEventListener('focusin', () => { hover = true; });
    viewport.addEventListener('focusout', () => { hover = false; });
    ['pointerdown', 'touchstart', 'wheel'].forEach((ev) => viewport.addEventListener(ev, stop, { passive: true }));
    dragScroll(viewport, stop);
    paint();
    requestAnimationFrame(tick);
  }

  // ---- mobile sticky bar: show after the hero button scrolls away, hide at the final button ----
  const hero = document.querySelector('a[data-whatsapp="hero"]');
  const final = document.querySelector('a[data-whatsapp="final"]');
  if ('IntersectionObserver' in window && hero && final) {
    const state = { heroGone: false, finalVisible: false };
    const update = () => body.classList.toggle('show-bar', state.heroGone && !state.finalVisible);
    new IntersectionObserver(([e]) => {
      state.heroGone = !e.isIntersecting && e.boundingClientRect.top < 0;
      update();
    }).observe(hero);
    new IntersectionObserver(([e]) => { state.finalVisible = e.isIntersecting; update(); }).observe(final);
  }

  // ---- header shadow once the page scrolls ----
  const onScroll = () => body.classList.toggle('scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ---- header menu: highlight the section in view; drop-down sheet on tablet/phone ----
  const header = document.querySelector('.header');
  const menuLinks = Array.from(document.querySelectorAll('.menu a[href^="#"]'));
  if (header && menuLinks.length) {
    const byId = new Map(menuLinks.map((a) => [a.getAttribute('href').slice(1), a]));
    // each top-level section maps to its own link, or carries the previous one (trust band -> Photos, teams -> How it works)
    let carry = null;
    const zones = Array.from(document.querySelectorAll('main > section')).map((sec) => {
      if (byId.has(sec.id)) carry = byId.get(sec.id);
      return { sec, link: carry };
    });
    let current = null;
    const spy = () => {
      const line = window.innerHeight * 0.35;
      let hit = null;
      zones.forEach((z) => { if (z.sec.getBoundingClientRect().top <= line) hit = z.link; });
      if (hit === current) return;
      if (current) { current.classList.remove('active'); current.removeAttribute('aria-current'); }
      current = hit;
      if (current) { current.classList.add('active'); current.setAttribute('aria-current', 'location'); }
    };
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => { ticking = false; spy(); });
    }, { passive: true });
    spy();

    const toggle = header.querySelector('.menu-toggle');
    if (toggle) {
      const setMenu = (open) => {
        header.classList.toggle('menu-open', open);
        toggle.setAttribute('aria-expanded', String(open));
      };
      toggle.addEventListener('click', () => setMenu(!header.classList.contains('menu-open')));
      menuLinks.forEach((a) => a.addEventListener('click', () => setMenu(false)));
      document.addEventListener('click', (e) => { if (!header.contains(e.target)) setMenu(false); });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && header.classList.contains('menu-open')) { setMenu(false); toggle.focus(); }
      });
      window.matchMedia('(min-width: 1221px)').addEventListener('change', (m) => { if (m.matches) setMenu(false); });
    }
  }

  // ---- mosaic gallery: tap/click any mosaic photo -> full-screen viewer; swipe or scroll through every mosaic
  // photo and the tour video (the video sits right after the main photo). Built from the DOM, so the Studio page
  // gets its own photos + studio tour automatically. ----
  const lb = document.querySelector('.lb');
  const shots = Array.from(document.querySelectorAll('.collage .shot'));
  if (lb && shots.length) {
    const track = lb.querySelector('.lb-track');
    const counter = lb.querySelector('.lb-count');
    const btnPrev = lb.querySelector('.lb-prev');
    const btnNext = lb.querySelector('.lb-next');
    const btnClose = lb.querySelector('.lb-close');
    const tour = document.querySelector('.rail .tour video');
    const figures = Array.from(document.querySelectorAll('.collage figure'));
    const mainFig = document.querySelector('.collage figure.c-main');
    let items = []; let index = 0; let vidIndex = -1; let lastFocus = null; let built = false;

    const build = () => {
      const ordered = (mainFig ? [mainFig] : []).concat(figures.filter((f) => f !== mainFig));
      items = ordered.map((fig) => {
        const img = fig.querySelector('img'); const tag = fig.querySelector('.tag');
        return { type: 'img', src: img.getAttribute('src'), alt: img.getAttribute('alt') || '', caption: tag ? tag.textContent : '', fig: fig };
      });
      if (tour) {
        const srcEl = tour.querySelector('source');
        const tourFig = tour.closest('figure'); const tourTag = tourFig ? tourFig.querySelector('.tag') : null;
        items.splice(Math.min(1, items.length), 0, {
          type: 'video', src: srcEl ? srcEl.getAttribute('src') : tour.getAttribute('src'), poster: tour.getAttribute('poster'),
          caption: tourTag ? tourTag.textContent : 'Video tour', label: tour.getAttribute('aria-label') || 'Video tour',
        });
      }
      track.textContent = '';
      items.forEach((it, i) => {
        const slide = document.createElement('figure');
        slide.className = 'lb-slide';
        if (it.type === 'img') {
          const img = document.createElement('img');
          img.src = it.src; img.alt = it.alt; img.decoding = 'async'; img.draggable = false;
          if (i > 1) img.loading = 'lazy';
          slide.appendChild(img);
        } else {
          vidIndex = i;
          const v = document.createElement('video');
          v.controls = true; v.playsInline = true; v.preload = 'none'; v.setAttribute('playsinline', '');
          v.setAttribute('aria-label', it.label);
          if (it.poster) v.poster = it.poster;
          const s = document.createElement('source'); s.src = it.src; s.type = 'video/mp4'; v.appendChild(s);
          slide.appendChild(v);
        }
        const cap = document.createElement('figcaption');
        cap.className = 'lb-cap'; cap.textContent = it.caption;
        slide.appendChild(cap);
        track.appendChild(slide);
      });
      built = true;
    };

    const video = () => track.querySelector('video');
    const sync = () => {
      counter.textContent = (index + 1) + ' / ' + items.length;
      btnPrev.disabled = index <= 0;
      btnNext.disabled = index >= items.length - 1;
      const v = video();
      if (v && !v.paused && index !== vidIndex) v.pause(); // never keep playing while viewing a photo
    };
    const goTo = (i, smooth) => {
      index = Math.max(0, Math.min(items.length - 1, i));
      track.scrollTo({ left: index * track.clientWidth, behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
      sync();
    };
    let spyFrame = 0;
    track.addEventListener('scroll', () => {
      if (lb.hidden || spyFrame) return;
      spyFrame = window.requestAnimationFrame(() => {
        spyFrame = 0;
        const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
        if (i !== index) { index = i; sync(); }
      });
    }, { passive: true });

    const open = (fig) => {
      if (!built) build();
      index = Math.max(0, items.findIndex((it) => it.fig === fig));
      lastFocus = document.activeElement;
      lb.hidden = false;
      document.documentElement.classList.add('lb-open');
      track.scrollLeft = index * track.clientWidth;
      sync();
      btnClose.focus({ preventScroll: true });
    };
    const close = () => {
      if (lb.hidden) return;
      const v = video(); if (v) v.pause();
      lb.hidden = true;
      document.documentElement.classList.remove('lb-open');
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    };

    shots.forEach((btn) => btn.addEventListener('click', () => open(btn.closest('figure'))));
    btnPrev.addEventListener('click', () => goTo(index - 1, true));
    btnNext.addEventListener('click', () => goTo(index + 1, true));
    btnClose.addEventListener('click', close);

    // keyboard: Esc closes, Left/Right step through slides (unless the video has focus, where arrows seek), Tab stays inside
    lb.addEventListener('keydown', (e) => {
      const inVideo = !!(e.target.closest && e.target.closest('video'));
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowLeft' && !inVideo) { e.preventDefault(); goTo(index - 1, true); }
      else if (e.key === 'ArrowRight' && !inVideo) { e.preventDefault(); goTo(index + 1, true); }
      else if (e.key === 'Tab') {
        const f = Array.from(lb.querySelectorAll('button:not([disabled]), video, [tabindex="0"]')).filter((el) => el.offsetParent !== null);
        if (!f.length) return;
        const first = f[0]; const last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || !lb.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    // mouse wheel / trackpad vertical scroll moves one slide at a time (lightbox only; ignore over the video)
    let wheelAt = 0;
    track.addEventListener('wheel', (e) => {
      if (e.target.closest('video') || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || Math.abs(e.deltaY) < 6) return;
      e.preventDefault();
      const now = Date.now();
      if (now - wheelAt < 450) return;
      wheelAt = now;
      goTo(index + (e.deltaY > 0 ? 1 : -1), true);
    }, { passive: false });
    // keep the same slide in view after rotation / resize
    window.addEventListener('resize', () => { if (!lb.hidden) track.scrollLeft = index * track.clientWidth; });
  }

  if (reduceMotion || !('IntersectionObserver' in window)) return;

  // ---- one-time shine on each WhatsApp button as it comes into view (not looping: WCAG 2.2.2) ----
  const shineIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('shine');
      shineIO.unobserve(e.target);
    });
  }, { threshold: 0.9 });
  document.querySelectorAll('.cta:not(.cta-outline)').forEach((el) => {
    if (el.closest('.mobile-bar') || el.classList.contains('cta-loop')) return; // hero runs its own CSS sweep
    shineIO.observe(el);
  });
  const bar = document.querySelector('.mobile-bar .cta');
  if (bar) {
    new MutationObserver((_, mo) => {
      if (body.classList.contains('show-bar')) { bar.classList.add('shine'); mo.disconnect(); }
    }).observe(body, { attributes: true, attributeFilter: ['class'] });
  }

  // ---- scroll reveal for below-the-fold blocks (hero never animates: it is the LCP) ----
  const groups = [
    '#amenities .head', '.room', '.building', '#photos .head', '.rail-wrap', '.rail-foot',
    '.trust-title', '.trust-list li', '#compare .head', '.cmp-wrap', '#location .head', '.loc > *',
    '#how .head', '.steps li', '.how-quote', '.team', '#faq .head', '.faq details', '.final-card',
  ];
  const revealIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      revealIO.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  groups.forEach((sel) => {
    document.querySelectorAll(sel).forEach((el) => {
      const sibs = Array.from(el.parentElement.children).filter((c) => c.matches(sel));
      el.style.setProperty('--d', `${Math.min(sibs.indexOf(el), 5) * 70}ms`);
      el.classList.add('reveal');
      revealIO.observe(el);
    });
  });
})();
