(() => {
  const gallery = document.querySelector('[data-scenery]');
  if (!gallery) return;

  const template = gallery.querySelector('[data-scenery-photos]');
  const photos = Array.from(template.content.querySelectorAll('[data-src]'), item => item.dataset);
  const fallback = gallery.querySelector('[data-scenery-fallback]')?.dataset;
  const cover = gallery.querySelector('[data-scenery-cover]');
  const initialImage = gallery.querySelector('[data-scenery-image]');
  const date = gallery.querySelector('[data-scenery-date]');
  const name = gallery.querySelector('[data-scenery-name]');
  const author = gallery.querySelector('[data-scenery-author]');
  const license = gallery.querySelector('[data-scenery-license]');
  const source = gallery.querySelector('[data-scenery-source]');
  const proof = gallery.querySelector('[data-scenery-proof]');
  const credits = gallery.querySelector('.scenery-credit-row');
  const error = gallery.querySelector('[data-scenery-error]');
  const retry = gallery.querySelector('[data-scenery-retry]');
  const status = gallery.querySelector('[data-scenery-status]');
  const controls = gallery.querySelector('[data-scenery-controls]');
  const newer = controls?.querySelector('[data-scenery-direction="-1"]');
  const older = controls?.querySelector('[data-scenery-direction="1"]');
  const count = gallery.querySelector('[data-scenery-count]');
  const opener = gallery.querySelector('[data-scenery-open]');
  const expand = gallery.querySelector('[data-scenery-expand]');
  const viewer = document.querySelector('[data-scenery-viewer]');
  const localImageTimeout = 20000;
  const loadFailureMessage = '风景照片加载失败，请重试。';
  const imageSrc = photo => photo.local || photo.src;

  let image = initialImage;
  let shown = photos[0];
  let displayedIndex = photos.length ? 0 : -1;
  let requestedIndex = 0;
  let requestId = 0;
  let requesting = false;
  let retryAction = null;
  let suppressClickUntil = 0;
  let lightbox = null;
  const records = new Map();
  let upgrading = null;

  // Look up the exact Commons file recorded with this slide, never a new search.
  async function getJson(url) {
    const options = { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' };
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) options.signal = AbortSignal.timeout(7000);
    const response = await fetch(url, options);
    if (!response.ok) throw new Error('Metadata unavailable');
    return response.json();
  }

  function checkedRecord(photo) {
    if (records.has(photo.src)) return records.get(photo.src);
    const request = (async () => {
      const key = new URL(photo.proof, 'https://changyuan.blog/').searchParams.get('photo');
      if (!/^p[0-9]{2,12}$/.test(key)) throw new Error('Invalid photo ID');
      const record = await getJson('/scenery/licenses/' + key + '.json');
      const url = new URL(record.original_file);
      if (record.permanent_link !== photo.source || record.used_image_url !== photo.src ||
          url.origin !== 'https://upload.wikimedia.org' || url.username || url.password ||
          !/^\/wikipedia\/commons\/[a-f0-9]\/[a-f0-9]{2}\/.+\.jpe?g$/i.test(url.pathname)) {
        throw new Error('Mismatched photo record');
      }
      return record;
    })();
    records.set(photo.src, request);
    request.catch(() => records.delete(photo.src));
    return request;
  }

  async function improvePhoto(zoomed = false) {
    const current = image, photo = shown;
    if (!photo || !current.naturalWidth || current.hidden || current.dataset.hd ||
        upgrading === current || typeof window === 'undefined') return;
    const pixels = current.clientWidth * (window.devicePixelRatio || 1);
    if (!zoomed && (!(pixels >= 1600) || window.navigator?.connection?.saveData)) return;
    upgrading = current;
    try {
      const record = await checkedRecord(photo);
      if (image !== current || !Number.isSafeInteger(record.page_id)) return;
      const api = new URL('https://commons.wikimedia.org/w/api.php');
      api.search = new URLSearchParams({
        action:'query', format:'json', formatversion:'2', origin:'*', prop:'info|imageinfo',
        pageids:record.page_id, iiprop:'sha1|mime|size|url', iiurlwidth:'3840'
      });
      const page = (await getJson(api.href)).query?.pages?.[0];
      const info = page?.imageinfo?.[0];
      if (image !== current || !info || page.lastrevid !== record.page_revision ||
          info.sha1 !== record.original_sha1 || info.mime !== 'image/jpeg' ||
          info.width <= current.naturalWidth) return;
      const useOriginal = info.width <= 3840;
      if (useOriginal && info.size > 9000000) return;
      const url = new URL(useOriginal ? record.original_file : info.thumburl);
      if (!['https://thumb.wikimedia.org','https://upload.wikimedia.org'].includes(url.origin) ||
          url.username || url.password || !url.pathname.startsWith('/wikipedia/commons/')) return;
      const high = await loadPhoto({src:url.href,name:photo.name});
      if (image !== current || high.naturalWidth <= current.naturalWidth ||
          Math.abs(high.naturalHeight - high.naturalWidth * current.naturalHeight / current.naturalWidth) > 3) return;
      high.dataset.hd = 'true';
      high.classList.remove('scenery-reveal');
      current.replaceWith(high);
      image = high;
      if (viewer?.open) lightbox.sharpen(high.src);
    } catch {
      // Network, licence, and decode failures leave the standard slide untouched.
    } finally {
      if (upgrading === current) upgrading = null;
    }
  }

  function waitForImage(picture, src, timeout = 9000) {
    return new Promise((resolve, reject) => {
      const finish = callback => {
        clearTimeout(timer);
        picture.removeEventListener('load', loaded);
        picture.removeEventListener('error', failed);
        callback();
      };
      const failed = () => finish(() => reject(new Error('Image load failed')));
      const loaded = () => {
        if (src && typeof picture.decode === 'function') picture.decode().then(() => finish(resolve), failed);
        else finish(resolve);
      };
      const timer = setTimeout(failed, timeout);
      picture.addEventListener('load', loaded, { once: true });
      picture.addEventListener('error', failed, { once: true });
      if (src) picture.src = src;
      else if (picture.complete) (picture.naturalWidth ? loaded : failed)();
    });
  }

  async function loadPhoto(photo) {
    const next = new Image();
    next.className = 'profile-lake scenery-reveal';
    next.setAttribute('data-scenery-image', '');
    next.alt = photo.name;
    next.decoding = 'async';
    next.draggable = false;
    next.referrerPolicy = 'no-referrer';
    try {
      await waitForImage(next, imageSrc(photo), photo.local ? localImageTimeout : undefined);
    } catch (error) {
      next.removeAttribute('src');
      throw error;
    }
    return next;
  }

  function display(next, photo, index) {
    const keepControls = !viewer?.open && controls?.getBoundingClientRect?.();
    image.replaceWith(next);
    image = next;
    shown = photo;
    displayedIndex = index;
    if (opener) {
      opener.hidden = false;
      opener.href = imageSrc(photo);
      opener.setAttribute('aria-label', '查看大图 · ' + photo.name);
    }
    if (lightbox) expand.hidden = false;
    cover.removeAttribute('data-photo-unavailable');
    credits.hidden = false;
    date.hidden = !photo.date;
    date.textContent = photo.date || '';
    if (photo.date) date.setAttribute('datetime', photo.date);
    else date.removeAttribute('datetime');
    name.textContent = photo.name;
    author.textContent = photo.author;
    license.textContent = photo.license;
    source.setAttribute('href', photo.source);
    proof.setAttribute('href', photo.proof);
    if (count) {
      count.hidden = index < 0;
      count.textContent = `${index + 1} / ${photos.length}`;
    }
    if (error.hidden) {
      status.textContent = index < 0
        ? `已显示备用风景，${photo.name}`
        : `${photo.date}，${photo.name}，第 ${index + 1} 张，共 ${photos.length} 张`;
    }
    if (viewer?.open) lightbox.refresh();
    improvePhoto();
    // Keep the paging controls under the pointer when image ratios change.
    if (keepControls?.height > 0 && keepControls.top >= 0 && keepControls.bottom <= window.innerHeight) {
      const delta = controls.getBoundingClientRect().top - keepControls.top;
      if (Math.abs(delta) > 1) window.scrollBy(0, delta);
    }
  }

  function clearError() {
    retryAction = null;
    error.hidden = true;
    status.textContent = '';
    lightbox?.message('');
  }

  function showError(action) {
    retryAction = action;
    error.hidden = false;
    status.textContent = loadFailureMessage;
    lightbox?.message(loadFailureMessage);
  }

  function recoverInitialImage() {
    if (image !== initialImage) return;
    displayedIndex = -1;
    initialImage.removeAttribute('src');
    initialImage.hidden = true;
    if (opener) opener.hidden = true;
    if (expand) expand.hidden = true;
    cover.setAttribute('data-photo-unavailable', '');
    date.hidden = true;
    name.textContent = '每日风景';
    credits.hidden = true;
    if (count) count.hidden = true;
    if (!requesting) selectPhoto(0, true);
  }

  retry.addEventListener('click', () => retryAction?.());
  if (opener && expand && viewer && typeof viewer.showModal === 'function') {
    lightbox = makeViewer();
    expand.hidden = false;
  }
  waitForImage(initialImage, undefined, photos[0].local ? localImageTimeout : undefined)
    .then(() => improvePhoto(), recoverInitialImage);
  if (typeof window !== 'undefined') window.addEventListener('resize', () => improvePhoto());

  function updateButtons() {
    newer?.setAttribute('aria-disabled', requestedIndex === 0);
    older?.setAttribute('aria-disabled', requestedIndex === photos.length - 1);
    if (viewer?.open) lightbox.buttons();
  }

  function move(step) {
    const index = requestedIndex + step;
    if (index >= 0 && index < photos.length) selectPhoto(index);
  }

  async function selectPhoto(index, fallbackOnly = false) {
    const id = ++requestId;
    requestedIndex = index;
    clearError();
    updateButtons();
    requesting = index !== displayedIndex;
    if (!requesting) return;
    const photo = photos[index];
    try {
      if (!fallbackOnly) {
        const next = await loadPhoto(photo).catch(() => null);
        if (id !== requestId) return;
        if (next) {
          display(next, photo, index);
          return;
        }
      }
      if (displayedIndex < 0 && fallback?.src && imageSrc(photo) !== imageSrc(fallback)) {
        const next = await loadPhoto(fallback).catch(() => null);
        if (id !== requestId) return;
        if (next) {
          display(next, fallback, -1);
          if (index === 0) return;
        }
      }
      requestedIndex = Math.max(0, displayedIndex);
      updateButtons();
      showError(() => selectPhoto(index));
    } finally {
      if (id === requestId) requesting = false;
    }
  }

  if (!controls) return;
  newer.addEventListener('click', () => move(-1));
  older.addEventListener('click', () => move(1));
  controls.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  });

  bindSwipe(cover, () => true);
  cover.setAttribute('data-swiping', '');
  controls.hidden = false;

  function bindSwipe(el, enabled) {
    let swipe = null;
    el.addEventListener('touchstart', event => {
      swipe = enabled() && event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    el.addEventListener('touchend', event => {
      const start = swipe;
      swipe = null;
      if (!start || event.touches.length || !enabled()) return;
      const end = Array.from(event.changedTouches).find(t => t.identifier === start.identifier);
      if (!end) return;
      const dx = end.clientX - start.clientX, dy = end.clientY - start.clientY;
      if (Math.abs(dx) >= 46 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        suppressClickUntil = Date.now() + 400;
        move(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
    el.addEventListener('touchcancel', () => { swipe = null; }, { passive: true });
  }

  function makeViewer() {
    const part = key => viewer.querySelector('[data-view-' + key + ']');
    const stage = part('stage'), full = part('original');
    const viewRetry = part('retry');
    const picture = new Image();
    picture.referrerPolicy = 'no-referrer';
    picture.draggable = false;
    stage.append(picture);
    let scale = 1, drag = null, sourceId = 0, trigger = null;
    const message = text => {
      part('message').textContent = text;
      viewRetry.hidden = !text;
    };
    const buttons = () => {
      part('newer').setAttribute('aria-disabled', requestedIndex === 0);
      part('older').setAttribute('aria-disabled', requestedIndex >= photos.length - 1);
      part('in').setAttribute('aria-disabled', scale >= 4);
      part('out').setAttribute('aria-disabled', scale <= 1);
      part('fit').textContent = scale + '×';
    };
    function zoom(value, point) {
      const w = image.naturalWidth, h = image.naturalHeight;
      if (!w || !h) return;
      const rect = stage.getBoundingClientRect();
      const x = point ? point.clientX - rect.left : stage.clientWidth / 2;
      const y = point ? point.clientY - rect.top : stage.clientHeight / 2;
      const fit = Math.min(rect.width / w, rect.height / h);
      const left = Math.max(0, (stage.clientWidth - w * fit * scale) / 2);
      const top = Math.max(0, (stage.clientHeight - h * fit * scale) / 2);
      const u = (stage.scrollLeft + x - left) / scale;
      const v = (stage.scrollTop + y - top) / scale;
      scale = Math.max(1, Math.min(4, value));
      if (scale > 1) improvePhoto(true);
      stage.classList.toggle('is-zoomed', scale > 1);
      picture.style.width = scale === 1 ? '' : w * fit * scale + 'px';
      picture.style.height = scale === 1 ? '' : h * fit * scale + 'px';
      stage.scrollLeft = scale === 1 ? 0 : u * scale - x;
      stage.scrollTop = scale === 1 ? 0 : v * scale - y;
      buttons();
    }
    async function originalLink() {
      const id = ++sourceId;
      full.hidden = true;
      full.removeAttribute('href');
      try {
        const record = await checkedRecord(shown);
        if (id !== sourceId || !viewer.open) return;
        full.setAttribute('href', record.original_file);
        full.hidden = false;
      } catch { /* The displayed photo can still be enlarged without metadata. */ }
    }
    function refresh() {
      picture.alt = image.alt;
      picture.src = image.currentSrc || image.src;
      part('title').textContent = name.textContent;
      part('author').textContent = [date.textContent, author.textContent, license.textContent].filter(Boolean).join(' · ');
      part('nav').hidden = !controls;
      part('count').textContent = displayedIndex < 0 ? '备用' : (displayedIndex+1) + ' / ' + photos.length;
      message(retryAction ? loadFailureMessage : '');
      zoom(1);
      originalLink();
    }
    function open(event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (Date.now() < suppressClickUntil || !image.naturalWidth || image.hidden || viewer.open) return;
      trigger = event.currentTarget;
      viewer.showModal();
      refresh();
    }
    opener.addEventListener('click', open);
    expand.addEventListener('click', open);
    viewRetry.addEventListener('click', () => retryAction?.());
    part('close').addEventListener('click', () => viewer.close());
    part('newer').addEventListener('click', () => move(-1));
    part('older').addEventListener('click', () => move(1));
    part('in').addEventListener('click', () => zoom(scale * 2));
    part('out').addEventListener('click', () => zoom(scale / 2));
    part('fit').addEventListener('click', () => zoom(1));
    stage.addEventListener('click', e => {
      if (Date.now() < suppressClickUntil) return;
      if (e.target === stage && scale === 1) { viewer.close(); return; }
      zoom(scale === 1 ? 2 : 1, e);
    });
    stage.addEventListener('pointerdown', e => {
      if (scale === 1 || e.pointerType === 'touch' || e.button !== 0) return;
      drag = {id:e.pointerId,x:e.clientX,y:e.clientY,left:stage.scrollLeft,top:stage.scrollTop};
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
      if (Math.abs(dx)+Math.abs(dy) < 4) return;
      suppressClickUntil = Date.now()+300;
      stage.classList.add('is-dragging');
      stage.scrollLeft = drag.left-dx;
      stage.scrollTop = drag.top-dy;
    });
    stage.addEventListener('lostpointercapture', () => {
      if (stage.classList.contains('is-dragging')) suppressClickUntil = Date.now()+300;
      stage.classList.remove('is-dragging');
      drag = null;
    });
    if (controls) bindSwipe(stage, () => scale === 1);
    viewer.addEventListener('keydown', e => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (!controls) return;
        move(e.key === 'ArrowLeft' ? -1 : 1);
      } else if (e.key === '+' || e.key === '=') zoom(scale * 2);
      else if (e.key === '-') zoom(scale / 2);
      else if (e.key === '0') zoom(1);
      else if (e.target === stage && (e.key === 'Enter' || e.key === ' ')) zoom(scale === 1 ? 2 : 1);
      else return;
      e.preventDefault();
    });
    window.addEventListener('resize', () => { if (viewer.open) zoom(1); });
    viewer.addEventListener('close', () => {
      ++sourceId;
      drag = null;
      picture.removeAttribute('src');
      trigger?.focus({preventScroll:true});
    });
    return {refresh, buttons, message, sharpen: src => { picture.src = src; }};
  }
})();
