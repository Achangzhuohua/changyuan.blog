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
  const status = gallery.querySelector('[data-scenery-status]');
  const controls = gallery.querySelector('[data-scenery-controls]');
  const count = gallery.querySelector('[data-scenery-count]');

  let image = initialImage;
  let displayedIndex = photos.length ? 0 : -1;
  let requestedIndex = 0;
  let requestId = 0;

  function waitForImage(picture, src) {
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
      const timer = setTimeout(failed, 9000);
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
    next.referrerPolicy = 'no-referrer';
    try {
      await waitForImage(next, photo.src);
    } catch (error) {
      next.removeAttribute('src');
      throw error;
    }
    return next;
  }

  function display(next, photo, index) {
    image.replaceWith(next);
    image = next;
    displayedIndex = index;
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
  }

  function showError() {
    const message = '风景照片加载失败，请重试。';
    error.textContent = message;
    error.hidden = false;
    status.textContent = message;
  }

  async function recoverInitialImage() {
    if (image !== initialImage) return;
    displayedIndex = -1;
    const failedSrc = initialImage.getAttribute('src');
    initialImage.removeAttribute('src');
    initialImage.hidden = true;
    cover.setAttribute('data-photo-unavailable', '');
    date.hidden = true;
    name.textContent = '每日风景';
    credits.hidden = true;
    if (count) count.hidden = true;
    if (!fallback?.src || failedSrc === fallback.src) {
      showError();
      return;
    }
    try {
      const next = await loadPhoto(fallback);
      if (image === initialImage) display(next, fallback, -1);
    } catch {
      if (image === initialImage) showError();
    }
  }

  waitForImage(initialImage).catch(recoverInitialImage);
  if (!controls) return;

  const newer = controls.querySelector('[data-scenery-direction="-1"]');
  const older = controls.querySelector('[data-scenery-direction="1"]');

  function updateButtons() {
    newer.setAttribute('aria-disabled', requestedIndex === 0);
    older.setAttribute('aria-disabled', requestedIndex === photos.length - 1);
  }

  async function move(step) {
    const index = requestedIndex + step;
    if (index < 0 || index >= photos.length) return;

    const id = ++requestId;
    requestedIndex = index;
    error.hidden = true;
    status.textContent = '';
    updateButtons();
    if (index === displayedIndex) return;

    let next;
    try {
      next = await loadPhoto(photos[index]);
    } catch {
      if (id !== requestId) return;
      requestedIndex = Math.max(0, displayedIndex);
      updateButtons();
      showError();
      return;
    }
    if (id !== requestId) return;
    error.hidden = true;
    display(next, photos[index], index);
  }

  newer.addEventListener('click', () => move(-1));
  older.addEventListener('click', () => move(1));
  controls.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  });

  let swipe = null;
  cover.addEventListener('touchstart', event => {
    swipe = event.touches.length === 1 && !event.target.closest('button') ? event.touches[0] : null;
  }, { passive: true });
  cover.addEventListener('touchend', event => {
    const start = swipe;
    swipe = null;
    if (!start || event.touches.length) return;
    const end = Array.from(event.changedTouches).find(touch => touch.identifier === start.identifier);
    if (!end) return;
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    if (Math.abs(dx) >= 46 && Math.abs(dx) > Math.abs(dy) * 1.4) move(dx < 0 ? 1 : -1);
  }, { passive: true });
  cover.addEventListener('touchcancel', () => { swipe = null; }, { passive: true });

  cover.setAttribute('data-swiping', '');
  controls.hidden = false;
})();
