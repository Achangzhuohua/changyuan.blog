(() => {
  'use strict';
  const assets = new URL('.', document.currentScript?.src || new URL('/', location.href));
  const article = document.querySelector('main article.reading[data-file]');
  const articleBody = article?.querySelector('.prose');
  // Keep the unrendered source for offline printing before KaTeX and Mermaid replace it.
  const articleHTML = articleBody?.innerHTML;
  const printButton = document.querySelector('[data-pdf]');
  const shareButton = document.querySelector('[data-share]');
  const brand = document.querySelector('.top .brand')?.textContent.trim() || 'Chang Zhuohua';
  const element = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  };
  const plain = text => String(text || '').replace(/\s+/g, ' ').trim();
  const list = value => Array.isArray(value) ? value : [];
  function limit(promise, ms, fallback) {
    let timer;
    return Promise.race([promise, new Promise(resolve => {
      timer = setTimeout(() => resolve(fallback), ms);
    })]).finally(() => clearTimeout(timer));
  }

  function currentPost(index) {
    const found = index?.posts.find(post => post.path === article.dataset.file);
    const canonical = new URL(document.head.querySelector('link[rel="canonical"]')?.href || location.href);
    canonical.search = canonical.hash = '';
    const excerpt = found?.text || found?.excerpt || articleBody.querySelector('p')?.textContent || articleBody.textContent;
    return {
      title: plain(article.querySelector('header h1')?.textContent) || found?.title,
      date: article.dataset.first?.slice(0, 10).replace(/-/g, '.') || found?.date,
      url: location.pathname, canonical: canonical.href,
      html: found?.html ?? articleHTML,
      excerpt: plain(excerpt).slice(0, 1000).replace(/\[\[([^\[\]\n]{1,400})\]\]/g,
        (_, key) => index?.resolve?.(key)?.caption || key.split('|').at(-1))
    };
  }

  function collection(index, key) {
    const root = index.folders.find(folder => folder.path === key);
    if (!root) throw new Error('未找到该文件夹，请刷新页面后重试。');
    const visited = new Set(), entries = [];
    function visit(folder, ancestors) {
      if (visited.has(folder.path)) return;
      visited.add(folder.path);
      const names = [...ancestors, folder.title];
      const available = new Map(index.posts
        .filter(post => post.folderKey === folder.path || (folder.url && post.folder === folder.url))
        .map(post => [post.path, post]));
      function include(path, trail) {
        if (!available.has(path)) return;
        entries.push({post: available.get(path), section: trail.join(' / ')});
        available.delete(path);
      }
      function chapters(nodes, trail) {
        for (const node of list(nodes)) {
          if (!plain(node?.title)) continue;
          const section = [...trail, plain(node.title)];
          for (const path of list(node.articles)) include(path, section);
          chapters(node.children, section);
        }
      }
      chapters(folder.toc, names);
      for (const path of available.keys()) include(path, names);
      for (const child of index.folders) {
        if (child.parent === folder.url) visit(child, names);
      }
    }
    visit(root, []);
    if (!entries.length) throw new Error('这个文件夹及其子文件夹里暂无文章。');
    return {title: root.title, entries};
  }

  // Rebuild only static document elements. Never attach a node from an article's HTML.
  const printable = new Set(('p br hr div span h1 h2 h3 h4 h5 h6 strong b i em del s u ins sub sup small ' +
    'a img figure figcaption blockquote pre code kbd table caption thead tbody tfoot tr th td ' +
    'ul ol li dl dt dd abbr cite mark q samp ruby rt rp time wbr').split(' '));
  const omit = new Set('style script iframe frame embed object template noscript button input select textarea nav canvas'.split(' '));
  function printBody(post, index) {
    if (typeof post.html !== 'string') throw new Error('文章内容尚未载入，请刷新页面后重试。');
    const template = element('template'), body = element('div', 'prose');
    template.innerHTML = post.html;
    const base = new URL(post.url, location.origin);
    function url(value) {
      if (!value) return;
      try {
        const destination = new URL(value, base);
        if (/^https?:$/.test(destination.protocol)) return destination;
      } catch (_) {}
    }
    function copy(source, parent, literal = false) {
      if (source.nodeType === 3) {
        const text = source.data;
        let position = 0;
        if (!literal && index?.resolve && text.includes('[[')) {
          for (const match of text.matchAll(/\[\[([^\[\]\n]{1,400})\]\]/g)) {
            const reference = index.resolve(match[1]);
            const href = url(reference?.href);
            if (!href) continue;
            const link = element('a', '', reference.caption);
            link.href = href.href;
            parent.append(text.slice(position, match.index), link);
            position = match.index + match[0].length;
          }
        }
        parent.append(text.slice(position));
        return;
      }
      const tag = source.localName;
      if (source.nodeType !== 1 || source.namespaceURI !== 'http://www.w3.org/1999/xhtml' || source.hasAttribute('hidden')) return;
      if (tag === 'script' && /^math\/tex(?:\s*;\s*mode\s*=\s*display)?$/i.test(source.type)) {
        const delimiter = /display/i.test(source.type) ? '$$' : '$';
        parent.append(delimiter + source.textContent + delimiter);
      }
      if (omit.has(tag)) return;
      let node = parent;
      if (printable.has(tag)) {
        node = element(tag);
        if (tag === 'img') {
          const src = url(source.getAttribute('src'));
          node.alt = source.getAttribute('alt') || '插图';
          if (src?.origin === location.origin) {
            node.src = src.href;
          } else {
            const label = element(src ? 'a' : 'span', '', '〔' + node.alt + '〕');
            if (src) label.href = src.href;
            parent.append(label);
            return;
          }
        }
        if (tag === 'a') {
          const href = url(source.getAttribute('href'));
          if (href) node.href = href.href;
        }
        for (const attr of ['colspan', 'rowspan', 'start']) {
          if (/^\d{1,5}$/.test(source.getAttribute(attr))) node.setAttribute(attr, source.getAttribute(attr));
        }
        for (const cls of source.classList) {
          if (/^(?:language-(?:math|latex|mermaid)|highlighter-rouge)$/.test(cls)) node.classList.add(cls);
        }
        parent.append(node);
      }
      const raw = literal || ['pre', 'code', 'a', 'kbd', 'samp'].includes(tag);
      for (const child of source.childNodes) copy(child, node, raw);
    }
    for (const child of template.content.childNodes) copy(child, body);
    return body;
  }

  function pagesFor({title, entries}, index) {
    const pages = element('div', 'cy-pages');
    if (title) {
      const contents = element('section', 'cy-contents'), items = element('ol');
      contents.append(element('p', 'cy-imprint', brand + '　/　共 ' + entries.length + ' 篇'), element('h1', '', title), items);
      for (const [i, {post, section}] of entries.entries()) {
        const item = element('li'), link = element('a', '', post.title);
        link.href = '#cy-article-' + i;
        item.append(link, element('small', '', section));
        items.append(item);
      }
      pages.append(contents);
    }
    for (const [i, {post, section}] of entries.entries()) {
      const page = element('article'), header = element('header');
      page.id = 'cy-article-' + i;
      const source = new URL(post.canonical || post.url, location.origin);
      if (!/^https?:$/.test(source.protocol)) throw new Error('文章地址有误。');
      const link = element('a', 'cy-source', source.href);
      link.href = source.href;
      header.append(element('p', 'cy-imprint', [section || brand, post.date].filter(Boolean).join('　·　')),
        element('h1', '', post.title), link);
      page.append(header, printBody(post, index));
      pages.append(page);
    }
    return pages;
  }

  let printing = false, noticeTimer;
  function notice(text, duration = 0) {
    let box = document.querySelector('.cy-export-status');
    clearTimeout(noticeTimer);
    if (!text) return box?.remove();
    if (!box) {
      box = element('div', 'cy-export-status');
      box.setAttribute('role', 'status');
      document.body.append(box);
    }
    box.textContent = text;
    if (duration) noticeTimer = setTimeout(() => box.remove(), duration);
  }
  async function print() {
    if (printing || !printButton) return;
    printing = printButton.disabled = true;
    notice('正在排版，请在打印窗口中选择“另存为 PDF”…');
    let pages, timer;
    function cleanup() {
      clearTimeout(timer);
      window.removeEventListener('afterprint', cleanup);
      window.removeEventListener('pagehide', cleanup);
      document.body.classList.remove('cy-printing');
      pages?.remove();
      printing = printButton.disabled = false;
      notice('');
    }
    try {
      const index = await limit(Promise.resolve(window.BlogIndex).catch(() => null), 10000, null);
      const folder = printButton.dataset.pdf === 'folder';
      if (folder && !index) throw new Error('文章索引暂时无法载入，请稍后重试。');
      const book = folder ? collection(index, printButton.dataset.key) : {entries: [{post: currentPost(index)}]};
      pages = pagesFor(book, index);
      document.body.append(pages);
      if (getComputedStyle(pages).position !== 'fixed') throw new Error('打印样式尚未载入，请刷新页面后重试。');
      await window.BlogRender?.(pages);
      const images = Array.from(pages.querySelectorAll('img'), image => image.decode?.().catch(() => {}));
      // Force layout so that fonts needed only by the printed content are requested.
      void pages.offsetHeight;
      await limit(Promise.all([...images, document.fonts?.ready]), 8000);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      document.body.classList.add('cy-printing');
      window.addEventListener('afterprint', cleanup);
      window.addEventListener('pagehide', cleanup);
      // Some mobile print sheets return immediately and never fire afterprint.
      timer = setTimeout(cleanup, 60000);
      window.print();
    } catch (error) {
      cleanup();
      notice(error.message || '无法打开打印窗口，请稍后重试。', 5000);
    }
  }

  let qrEngine;
  function loadQR() {
    if (window.QRCode?.toCanvas) return Promise.resolve();
    if (!qrEngine) qrEngine = new Promise((resolve, reject) => {
      const script = element('script');
      script.src = new URL('qr-engine.js', assets).href;
      script.onload = resolve;
      script.onerror = () => { qrEngine = null; script.remove(); reject(new Error()); };
      document.head.append(script);
    });
    return qrEngine;
  }
  async function photo() {
    // Share cards use the same checked daily photograph as the blog.
    const cover = await limit(fetch(new URL('scenery-card.json', assets), {
      credentials: 'omit', cache: 'no-cache', redirect: 'error'
    }).then(r => r.ok ? r.json() : null).catch(() => null), 2500, null);
    const src = cover?.src;
    const commons = /^https:\/\/(?:thumb\.wikimedia\.org\/wikipedia\/commons\/thumb\/|upload\.wikimedia\.org\/wikipedia\/commons\/)[^\s?#\\]+$/;
    let url;
    if (typeof src !== 'string') return null;
    const local = /^\/scenery\/(?:p[0-9]{2,4}|rolling\/p[0-9]{5,12})\.jpg$/.test(src);
    if (local) {
      url = new URL(src.slice(1), assets);
    } else {
      if (!commons.test(src)) return null;
      url = new URL(src);
      if (!commons.test(url.href)) return null;
    }

    const controller = new AbortController();
    let objectURL;
    const read = async () => {
      const response = await fetch(url, {
        mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal
      });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) return null;
      const blob = await response.blob();
      if (controller.signal.aborted) return null;
      objectURL = URL.createObjectURL(blob);
      return new Promise(resolve => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = objectURL;
      });
    };
    try {
      return await limit(read().catch(() => null), local ? 20000 : 6000, null);
    } finally {
      controller.abort();
      if (objectURL) URL.revokeObjectURL(objectURL);
    }
  }

  function lines(ctx, text, width, count) {
    const output = [];
    let line = '';
    const input = plain(text).slice(0, 1000);
    const glyphs = Intl.Segmenter
      ? Array.from(new Intl.Segmenter('zh', {granularity: 'grapheme'}).segment(input), part => part.segment)
      : Array.from(input);
    for (const glyph of glyphs) {
      if (ctx.measureText(line + glyph).width > width) {
        if (output.length === count - 1) {
          const last = Array.from(line);
          while (last.length && ctx.measureText(last.join('') + '…').width > width) last.pop();
          line = last.join('').trimEnd() + '…';
          break;
        }
        output.push(line.trimEnd());
        line = '';
      }
      if (line || glyph !== ' ') line += glyph;
    }
    if (line) output.push(line);
    return output;
  }

  function drawCard(post, image, qr) {
    const canvas = element('canvas');
    canvas.width = 1200;
    canvas.height = 1500;
    const ctx = canvas.getContext('2d');
    const sans = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
    const serif = 'Georgia,"Songti SC","Noto Serif CJK SC","SimSun",serif';
    ctx.fillStyle = '#fcfcf9';
    ctx.fillRect(0, 0, 1200, 1500);
    if (image) {
      const scale = Math.max(1200 / image.naturalWidth, 520 / image.naturalHeight);
      const w = 1200 / scale, h = 520 / scale;
      ctx.drawImage(image, (image.naturalWidth - w) / 2, (image.naturalHeight - h) * .34, w, h, 0, 0, 1200, 520);
    } else {
      const gradient = ctx.createLinearGradient(0, 0, 1200, 520);
      gradient.addColorStop(0, '#154948');
      gradient.addColorStop(1, '#73aaa4');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 1200, 520);
      ctx.fillStyle = '#f4c28c';
      ctx.beginPath();
      ctx.arc(890, 180, 75, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#192f34';
      ctx.fill(new Path2D('M0 415 L240 210 L465 400 L720 277 L1200 464 V520 H0 Z'));
    }
    ctx.fillStyle = '#d05a37';
    ctx.fillRect(80, 598, 52, 5);
    ctx.font = '32px ' + sans;
    ctx.fillStyle = '#106567';
    ctx.fillText(post.date || '', 156, 612);
    ctx.fillStyle = '#192f34';
    let title, size;
    for (size of [78, 68, 58]) {
      ctx.font = '700 ' + size + 'px ' + serif;
      title = lines(ctx, post.title, 1040, 3);
      if (!title.at(-1)?.endsWith('…')) break;
    }
    let y = 734;
    for (const line of title) {
      ctx.fillText(line, 80, y);
      y += Math.round(size * 1.32);
    }
    ctx.font = '38px ' + sans;
    ctx.fillStyle = '#425d60';
    const count = Math.max(2, Math.min(5, Math.floor((1160 - y) / 60) + 1));
    for (const line of lines(ctx, post.excerpt, 1040, count)) {
      ctx.fillText(line, 80, y + 8);
      y += 60;
    }
    ctx.fillStyle = '#d4dfda';
    ctx.fillRect(80, 1192, 1040, 2);
    ctx.fillStyle = '#192f34';
    ctx.font = '700 50px ' + serif;
    ctx.fillText(brand, 80, 1320, 690);
    ctx.font = '31px ' + sans;
    ctx.fillStyle = '#106567';
    ctx.fillText(new URL(post.canonical).hostname + '　/　扫码阅读全文', 80, 1390, 710);
    ctx.imageSmoothingEnabled = false;
    const side = Math.min(264, qr.width);
    ctx.drawImage(qr, 1136 - side, 1350 - side / 2, side, side);
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error()), 'image/png'));
  }

  async function share() {
    if (!article || document.querySelector('.cy-card[open]')) return;
    const dialog = element('dialog', 'cy-card'), bar = element('div', 'cy-card-bar');
    const close = element('button', '', '关闭'), download = element('a', '', '下载 PNG');
    const status = element('p', '', '正在生成分享卡片…');
    dialog.setAttribute('aria-label', '文章分享卡片');
    status.setAttribute('role', 'status');
    close.type = 'button';
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    let objectURL;
    dialog.addEventListener('close', () => {
      if (objectURL) URL.revokeObjectURL(objectURL);
      dialog.remove();
    });
    bar.append(element('strong', '', '分享卡片'), close);
    dialog.append(bar, status);
    document.body.append(dialog);
    dialog.showModal();
    try {
      const [index, image] = await Promise.all([
        limit(Promise.resolve(window.BlogIndex).catch(() => null), 2500, null), photo(), loadQR()
      ]);
      if (!dialog.open) return;
      const post = currentPost(index), qr = element('canvas');
      await window.QRCode.toCanvas(qr, post.canonical, {
        margin: 4, scale: 6, errorCorrectionLevel: 'M', color: {dark: '#102b30', light: '#ffffff'}
      });
      let blob;
      try { blob = await drawCard(post, image, qr); }
      catch (error) {
        if (!image || error.name !== 'SecurityError') throw error;
        blob = await drawCard(post, null, qr);
      }
      if (!dialog.open) return;
      const preview = element('img');
      preview.alt = post.title + ' · 文章分享卡片';
      objectURL = URL.createObjectURL(blob);
      preview.src = download.href = objectURL;
      download.download = Array.from(post.title.replace(/[\\/:*?"<>|\x00-\x1f]/g, '-')).slice(0, 70).join('') + '.png';
      status.replaceWith(preview, download);
    } catch (_) {
      status.textContent = '暂时无法生成卡片，请检查网络后重试。';
    }
  }

  printButton?.addEventListener('click', print);
  shareButton?.addEventListener('click', share);
  window.BlogExport = {print, share};
})();
