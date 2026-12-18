/* RAHEEQ's read-only fact bubble. Load with raheeq-bee.css. */
(() => {
  'use strict';
  if (window.ReheeqBee) return;

  const KEY = 'raheeq:bee-facts:dismissed:v1';
  const GUARDS = '.hs__copy,.hero__copy,a[href],button,input,select,textarea,summary,[contenteditable]:not([contenteditable="false"]),[role="button"],[data-raheeq-bee-avoid]';
  const PAUSES = '#orderForm,dialog[open],[aria-modal="true"],.menu-btn[aria-expanded="true"],[data-raheeq-bee-pause]';
  const BRAND_BEE = 'data:image/webp;base64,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';
  const EXIT_MS = 440;
  let active;
  let dismissedInPage = false;

  function create(tag, cls, body) {
    const node = document.createElement(tag);
    node.className = cls;
    if (body) node.textContent = body;
    return node;
  }

  function dismissed() {
    try { return dismissedInPage || window.localStorage.getItem(KEY) === '1'; }
    catch { return dismissedInPage; }
  }

  function box(node) {
    if (!node.getClientRects().length) return null;
    const css = getComputedStyle(node);
    if (css.visibility !== 'visible') return null;
    const r = node.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : null;
  }

  function intersects(a, b, margin = 0) {
    return a.left < b.right + margin && b.left < a.right + margin &&
           a.top < b.bottom + margin && b.top < a.bottom + margin;
  }

  function addSelector(base, extra) {
    if (typeof extra !== 'string' || !extra.trim()) return base;
    try { document.querySelector(extra); return `${base},${extra}`; }
    catch { return base; }
  }

  function milliseconds(value, fallback, min) {
    return Number.isFinite(value) ? Math.min(2147480000, Math.max(min, value)) : fallback;
  }

  function start(options = {}) {
    if (!document.body) return false;
    const facts = Array.isArray(options.facts) ? options.facts
      .filter(s => typeof s === 'string')
      .map(s => s.trim().replace(/^هل تعلم\s*[؟?٬،.:…]?\s*/, '').trim())
      .filter(s => s && [...s].length <= 240) : [];
    if (dismissed() || !facts.length) return false;
    stop();

    const interval = milliseconds(options.intervalMs, 90000, 1000);
    const firstDelay = milliseconds(options.firstDelayMs, 18000, 0);
    const hold = milliseconds(options.visibleMs, 9500, 1800);
    const guardSelector = addSelector(GUARDS, options.avoidSelector);
    const pauseSelector = addSelector(PAUSES, options.pauseSelector);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const listeners = new AbortController();
    const signal = listeners.signal;
    const overlay = create('div', 'raheeq-bee');
    overlay.dir = 'rtl';
    overlay.lang = 'ar-EG';
    overlay.hidden = true;
    overlay.dataset.phase = 'measure';
    const bee = create('div', 'raheeq-bee__badge');
    const img = create('img', 'raheeq-bee__image');
    img.alt = '';
    img.width = 128;
    img.height = 111;
    img.draggable = false;
    img.src = typeof options.beeSrc === 'string' && options.beeSrc ? options.beeSrc : BRAND_BEE;
    bee.setAttribute('aria-hidden', 'true');
    bee.append(img);
    const card = create('div', 'raheeq-bee__card');
    const title = create('p', 'raheeq-bee__title', 'هل تعلم؟');
    const label = create('p', 'raheeq-bee__label', 'مساعد رحيق بالذكاء الاصطناعي');
    const content = create('p', 'raheeq-bee__content');
    for (const piece of [title, label, content]) piece.setAttribute('aria-hidden', 'true');
    const close = create('button', 'raheeq-bee__close');
    close.type = 'button';
    close.title = 'إيقاف رسائل هل تعلم';
    close.setAttribute('aria-label', 'إيقاف رسائل هل تعلم نهائيًا');
    const cross = create('span', 'raheeq-bee__cross', '×');
    cross.setAttribute('aria-hidden', 'true');
    close.append(cross);
    card.append(title, content, label, close);
    overlay.append(bee, card);
    const live = create('div', 'raheeq-bee__sr');
    live.lang = 'ar-EG';
    live.dir = 'rtl';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    document.body.append(overlay);
    // If styles failed to load, leave no visible or accessibility clutter.
    if (getComputedStyle(overlay).position !== 'fixed') { overlay.remove(); return false; }
    document.body.append(live);

    let nextTimer, holdTimer, exitTimer, layoutFrame;
    let current = 0;
    let due = Date.now() + firstDelay;
    let lastMotion = 0;
    let focusedFrom = null;
    let visible = false;
    let paused = false;
    const frame = window.visualViewport;
    const on = (target, event, handler, opts = {}) => target.addEventListener(event, handler, { ...opts, signal });

    function schedule(delay = due - Date.now()) {
      window.clearTimeout(nextTimer);
      if (!paused && !document.hidden) nextTimer = window.setTimeout(show, Math.max(0, delay));
    }

    function busy() {
      const focus = document.activeElement;
      return !!focus && focus !== close && (
        (focus.isContentEditable || focus.matches('input,textarea,select')) ||
        focus.closest('[data-raheeq-bee-pause]')
      );
    }

    function place(keepPosition = false) {
      const viewport = {
        left: frame ? frame.offsetLeft : 0, top: frame ? frame.offsetTop : 0,
        width: frame ? frame.width : document.documentElement.clientWidth,
        height: frame ? frame.height : document.documentElement.clientHeight
      };
      viewport.right = viewport.left + viewport.width;
      viewport.bottom = viewport.top + viewport.height;
      if (viewport.height < 370 || (frame && frame.scale > 1.05)) return false;
      // Yield the entire screen while the order form, modal or chat is in view.
      for (const node of document.querySelectorAll(pauseSelector)) {
        const r = box(node);
        if (r && intersects(viewport, r)) return false;
        if (node.matches('.menu-btn[aria-expanded="true"]') && r) return false;
      }
      const obstacles = [];
      for (const node of document.querySelectorAll(guardSelector)) {
        if (overlay.contains(node)) continue;
        const r = box(node);
        if (r && intersects(viewport, r, 28)) obstacles.push(r);
      }
      const currentBox = overlay.getBoundingClientRect();
      const { width, height } = currentBox;
      if (width + 36 > viewport.width || height + 76 > viewport.height) return false;
      const fits = r => r.left >= viewport.left + 12 && r.right <= viewport.right - 12 &&
        r.top >= viewport.top + 70 && r.bottom <= viewport.bottom - 26 &&
        !obstacles.some(other => intersects(r, other, 20));
      if (keepPosition && fits(currentBox)) return true;
      const xOffsets = viewport.width >= 760 ? [0, -.18, .18] : [0];
      for (const y of [.5, .39, .61, .72, .28, .79, .21, .86, .14]) {
        for (const dx of xOffsets) {
          const x = viewport.left + viewport.width * (.5 + dx);
          const midY = viewport.top + viewport.height * y;
          const r = { left: x - width / 2, right: x + width / 2,
            top: midY - height / 2, bottom: midY + height / 2 };
          if (!fits(r)) continue;
          overlay.style.setProperty('--rb-x', `${x}px`);
          overlay.style.setProperty('--rb-y', `${midY}px`);
          return true;
        }
      }
      return false;
    }

    function recheck() {
      if (!visible || layoutFrame) return;
      layoutFrame = window.requestAnimationFrame(() => {
        layoutFrame = undefined;
        if (visible && (busy() || !place(true))) hide(true);
      });
    }
    const changes = new MutationObserver(records => {
      if (records.some(r => !overlay.contains(r.target) && !live.contains(r.target))) recheck();
    });
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(recheck) : null;
    function watchLayout() {
      changes.observe(document.body, { childList: true, subtree: true, attributes: true,
        attributeFilter: ['class', 'hidden', 'aria-modal', 'aria-expanded', 'open', 'data-raheeq-bee-pause'] });
      if (sizes) {
        sizes.observe(overlay);
        for (const node of document.querySelectorAll('#heroSlides, #orderForm, [data-raheeq-bee-avoid]')) sizes.observe(node);
      }
    }
    function unwatchLayout() {
      changes.disconnect();
      sizes?.disconnect();
      if (layoutFrame) window.cancelAnimationFrame(layoutFrame);
      layoutFrame = undefined;
    }

    function finish() {
      window.clearTimeout(exitTimer);
      overlay.hidden = true;
      overlay.dataset.phase = 'measure';
      live.textContent = '';
    }

    function hide(immediate = false) {
      visible = false;
      unwatchLayout();
      window.clearTimeout(holdTimer);
      if (immediate || motion.matches || overlay.hidden) { finish(); return; }
      overlay.dataset.phase = 'exit';
      close.tabIndex = -1;
      exitTimer = window.setTimeout(finish, EXIT_MS);
    }

    function startHold() {
      window.clearTimeout(holdTimer);
      if (visible && document.activeElement !== close && !close.matches(':hover')) {
        holdTimer = window.setTimeout(hide, hold);
      }
    }

    function show() {
      if (dismissed()) { stop(); return; }
      if (paused || document.hidden) return;
      if (visible || !overlay.hidden || Date.now() - lastMotion < 1200 || busy()) { schedule(2500); return; }
      if (img.complete && !img.naturalWidth) { stop(); return; }
      if (!img.complete || (document.fonts && document.fonts.status === 'loading')) { schedule(800); return; }
      content.textContent = facts[current];
      overlay.hidden = false;
      if (!place()) { finish(); schedule(3000); return; }
      current = (current + 1) % facts.length;
      due = Date.now() + interval;
      close.tabIndex = 0;
      overlay.dataset.phase = 'show';
      visible = true;
      watchLayout();
      live.textContent = `${title.textContent} ${content.textContent} ${label.textContent}.`;
      startHold();
      schedule();
    }

    function moved() {
      lastMotion = Date.now();
      if (!overlay.hidden) hide(true);
    }

    function dismiss() {
      dismissedInPage = true;
      try { window.localStorage.setItem(KEY, '1'); } catch { /* In-memory fallback. */ }
      if (document.activeElement === close && focusedFrom instanceof HTMLElement &&
          focusedFrom.isConnected && focusedFrom !== document.body) {
        focusedFrom.focus({ preventScroll: true });
      }
      stop();
    }

    on(close, 'click', dismiss);
    on(close, 'pointerenter', () => window.clearTimeout(holdTimer));
    on(close, 'pointerleave', startHold);
    on(close, 'focus', event => { focusedFrom = event.relatedTarget; window.clearTimeout(holdTimer); });
    on(close, 'blur', () => queueMicrotask(startHold));
    on(document, 'focusin', () => { if (busy() && !overlay.hidden) hide(true); });
    on(document, 'click', event => {
      if (visible && event.target instanceof Element && !overlay.contains(event.target) &&
          event.target.closest(guardSelector)) hide(true);
    }, { capture: true });
    on(document, 'keydown', event => {
      if (event.key === 'Escape' && !event.defaultPrevented && visible && !busy() &&
          !document.querySelector('dialog[open],[aria-modal="true"],.menu-btn[aria-expanded="true"]')) dismiss();
    });
    on(document, 'visibilitychange', () => {
      if (document.hidden) { window.clearTimeout(nextTimer); hide(true); }
      else schedule();
    });
    on(window, 'scroll', moved, { passive: true, capture: true });
    on(window, 'resize', moved, { passive: true });
    if (frame) {
      on(frame, 'scroll', moved, { passive: true });
      on(frame, 'resize', moved, { passive: true });
    }
    on(window, 'storage', event => { if (event.key === KEY && event.newValue === '1') stop(); });
    active = {
      stop() { listeners.abort(); window.clearTimeout(nextTimer); hide(true); overlay.remove(); live.remove(); },
      pause() { paused = true; window.clearTimeout(nextTimer); hide(true); },
      resume() { if (paused) { paused = false; schedule(); } }
    };
    schedule();
    return true;
  }

  function stop() {
    if (active) { active.stop(); active = null; }
  }

  window.ReheeqBee = Object.freeze({ start, stop, pause: () => active?.pause(), resume: () => active?.resume() });
})();
