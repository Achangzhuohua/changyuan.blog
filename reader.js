(() => {
  'use strict';

  const article = document.querySelector('main.shell > article.reading');
  const prose = article?.querySelector(':scope > .prose');

  const assets = new URL('.', document.currentScript?.src || new URL('/', location.href));
  const element = (tag, className) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  };

  const loaded = new Map();
  function loadAsset(filename, tag) {
    if (loaded.has(filename)) return loaded.get(filename);
    const task = new Promise((resolve, reject) => {
      const node = element(tag);
      const url = new URL(filename, assets).href;
      if (tag === 'link') {
        node.rel = 'stylesheet';
        node.href = url;
      } else {
        node.src = url;
      }
      node.onload = resolve;
      node.onerror = error => { loaded.delete(filename); reject(error); };
      document.head.append(node);
    });
    loaded.set(filename,task);
    return task;
  }

  function articleOutline() {
    const owners = new Map();
    for (const node of document.querySelectorAll('[id]')) {
      if (node.id && !owners.has(node.id)) owners.set(node.id, node);
    }
    const list = element('ul');
    const entries = [];
    for (const heading of prose.querySelectorAll('h2,h3,h4')) {
      const label = heading.textContent.trim().replace(/\s+/g, ' ');
      if (!label || heading.closest('[hidden]')) continue;
      if (!heading.id || owners.get(heading.id) !== heading) {
        const base = heading.id || label.normalize('NFKC').toLowerCase()
          .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-').replace(/^-|-$/g, '') || 'section';
        let id = base;
        for (let suffix = 2; owners.has(id); suffix++) id = `${base}-${suffix}`;
        heading.id = id;
        owners.set(id, heading);
      }
      heading.classList.add('reader-heading');
      const item = element('li', `reader-level-${heading.localName.slice(1)}`);
      const link = element('a');
      link.setAttribute('href', `#${encodeURIComponent(heading.id)}`);
      link.textContent = label;
      item.append(link);
      list.append(item);
      entries.push({ heading, link });
    }
    if (entries.length) {
      const sidebar = element('div', 'reader-sidebar');
      const panel = element('details', 'reader-outline');
      const title = element('summary');
      title.textContent = '文章目录';
      const nav = element('nav');
      nav.setAttribute('aria-label', title.textContent);
      nav.append(list);
      panel.append(title, nav);
      sidebar.append(panel);
      prose.before(sidebar);

      const wide = window.matchMedia('(min-width: 1180px)');
      const setExpanded = () => panel.toggleAttribute('open', wide.matches);
      setExpanded();
      wide.addEventListener('change', setExpanded);
    }
    return entries;
  }

  function readingProgress(entries) {
    const storageKey = `cy-article-position:${location.pathname.replace(/\/$/, '')}`;
    const progress = element('div', 'reader-progress');
    const bar = element('span');
    progress.setAttribute('role', 'progressbar');
    progress.setAttribute('aria-label', '阅读进度');
    progress.append(bar);
    article.prepend(progress);

    let saved;
    for (const storageName of ['localStorage', 'sessionStorage']) {
      try {
        const value = JSON.parse(window[storageName].getItem(storageKey));
        if (value && Number.isFinite(value.offset) && value.offset >= 0) {
          saved = value;
          break;
        }
      } catch (_) {}
    }

    if (saved) {
      const resume = element('button', 'reader-resume');
      resume.type = 'button';
      resume.textContent = '继续上次阅读';
      prose.before(resume);
      resume.addEventListener('click', () => {
        const anchor = entries.find(entry => entry.heading.id === saved.heading)?.heading;
        const useAnchor = anchor && Number.isFinite(saved.headingOffset);
        const target = useAnchor ? anchor : article;
        const offset = useAnchor ? saved.headingOffset : saved.offset;
        const articleTop = article.getBoundingClientRect().top + window.scrollY;
        const proseEnd = prose.getBoundingClientRect().bottom + window.scrollY;
        const top = target.getBoundingClientRect().top + window.scrollY + offset;
        const destination = Math.min(Math.max(articleTop, top), Math.max(articleTop, proseEnd - 40));
        const focusTarget = anchor || prose;
        if (!focusTarget.hasAttribute('tabindex')) focusTarget.setAttribute('tabindex', '-1');
        focusTarget.focus({ preventScroll: true });
        window.scrollTo({ top: destination, behavior: 'instant' });
      });
    }

    let frame = 0;
    let timer = 0;
    let position;
    let interacted = false;
    let changedScroll = false;
    let active;
    let lastPercent;

    function persist() {
      window.clearTimeout(timer);
      timer = 0;
      if (position === undefined) return;
      for (const storageName of ['localStorage', 'sessionStorage']) {
        try {
          const storage = window[storageName];
          if (position === null) storage.removeItem(storageKey);
          else storage.setItem(storageKey, JSON.stringify(position));
        } catch (_) {}
      }
      position = undefined;
    }

    const masthead = document.querySelector('body > .top');
    function update() {
      frame = 0;
      const visibleTop = masthead?.getBoundingClientRect().height || 0;
      const start = article.getBoundingClientRect().top;
      const end = prose.getBoundingClientRect().bottom;
      const distance = end - start - window.innerHeight + visibleTop;
      const ratio = distance > 0 ? Math.max(0, Math.min(1, (visibleTop - start) / distance)) : Number(end <= window.innerHeight);
      const percent = Math.round(ratio * 100);
      if (lastPercent !== percent) {
        bar.style.transform = `scaleX(${ratio})`;
        progress.setAttribute('aria-valuenow', String(percent));
        lastPercent = percent;
      }

      let current;
      let currentTop;
      for (const entry of entries) {
        const top = entry.heading.getBoundingClientRect().top;
        if (top > visibleTop + 60) break;
        current = entry;
        currentTop = top;
      }
      if (current !== active) {
        active?.link.removeAttribute('aria-current');
        current?.link.setAttribute('aria-current', 'location');
        active = current;
      }

      if (changedScroll && interacted && start < -24) {
        position = ratio >= 1 ? null : {
          offset: -start,
          heading: current?.heading.id,
          headingOffset: current ? -currentTop : undefined
        };
        if (!timer) timer = window.setTimeout(persist, 250);
      }
      changedScroll = false;
    }

    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }

    function markInteraction() { interacted = true; }
    for (const event of ['wheel', 'touchmove', 'pointerdown']) {
      window.addEventListener(event, markInteraction, { passive: true, once: true });
    }
    window.addEventListener('keydown', event => {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'End', 'Home', ' '].includes(event.key)) markInteraction();
    });
    window.addEventListener('scroll', () => {
      changedScroll = true;
      schedule();
    }, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('pagehide', () => {
      if (changedScroll) update();
      persist();
    });
    if (typeof ResizeObserver === 'function') new ResizeObserver(schedule).observe(prose);
    update();
    return schedule;
  }

  function fencedBlocks(language, scope) {
    const marker = `.language-${language}`;
    return [...scope.querySelectorAll('pre')].filter(pre =>
      pre.matches(marker) || pre.querySelector(`code${marker}`) || pre.closest(`div${marker}.highlighter-rouge`)
    );
  }

  function inlineMath(text) {
    // Kramdown may emit MathJax delimiters instead of script elements.
    const formulas = [];
    let cursor = 0;
    const addDollars = (end) => {
      for (const item of dollarMath(text.slice(cursor, end))) {
        formulas.push({ ...item, start: cursor + item.start, end: cursor + item.end });
      }
    };
    for (const match of text.matchAll(/\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g)) {
      addDollars(match.index);
      cursor = match.index + match[0].length;
      formulas.push({start: match.index, end: cursor, source: match[1] ?? match[2], display: match[1] !== undefined});
    }
    addDollars(text.length);
    return formulas;
  }

  function dollarMath(text) {
    const formulas = [];
    let opening;
    for (const delimiter of text.matchAll(/\$+/g)) {
      const start = delimiter.index;
      const length = delimiter[0].length;
      let previous = start - 1;
      while (text[previous] === '\\') previous--;
      if ((start - 1 - previous) % 2 || length > 2) continue;

      if (opening?.length === length) {
        const source = text.slice(opening.start + length, start);
        const end = start + length;
        if (source.trim() && (length === 2 || (!/\s$|\n/.test(source) && !/\d/.test(text[end] || '')))) {
          formulas.push({ start: opening.start, end, source, display: length === 2 });
          opening = undefined;
          continue;
        }
      }
      if (opening?.length === 2) continue;
      if (length === 2 || /\S/.test(text[start + 1] || '')) opening = { start, length };
    }
    return formulas;
  }

  function mathSources(prose) {
    const formulas = [...fencedBlocks('math', prose), ...fencedBlocks('latex', prose)]
      .map(node => ({ node, source: node.textContent, display: true }));
    const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (/[$]|\\[\[(]/.test(node.data) && !node.parentElement.closest('code,pre,script,style,textarea,kbd,samp,math,noscript,.katex')) textNodes.push(node);
    }
    for (const text of textNodes) {
      const matches = inlineMath(text.data);
      if (!matches.length) continue;
      const fragment = document.createDocumentFragment();
      let start = 0;
      for (const formula of matches) {
        fragment.append(document.createTextNode(text.data.slice(start, formula.start)));
        const node = element('span', 'reader-math-source');
        node.textContent = text.data.slice(formula.start, formula.end);
        fragment.append(node);
        formulas.push({ node, source: formula.source, display: formula.display });
        start = formula.end;
      }
      fragment.append(document.createTextNode(text.data.slice(start)));
      text.replaceWith(fragment);
    }
    for (const script of prose.querySelectorAll('script[type]')) {
      const type = /^math\/tex(?:\s*;\s*mode\s*=\s*(display))?\s*$/i.exec(script.getAttribute('type'));
      if (!type) continue;
      const source = script.textContent;
      const node = element('span', 'reader-math-source');
      const delimiter = type[1] ? '$$' : '$';
      node.textContent = delimiter + source.trim() + delimiter;
      script.replaceWith(node);
      formulas.push({ node, source, display: Boolean(type[1]) });
    }
    return formulas;
  }

  let mathCopyStatus;
  let mathCopyTimer;
  let mathCopyRequest = 0;

  function manualMathCopy(source, trigger) {
    const dialog = element('dialog', 'reader-math-copy-dialog');
    dialog.setAttribute('aria-label', '无法自动复制，请手动复制公式');
    const message = element('p');
    message.textContent = '无法自动复制。请复制下方的 LaTeX，可以使用快捷键或长按文本。';
    const field = element('textarea');
    field.setAttribute('aria-label', 'LaTeX 源码');
    field.setAttribute('spellcheck', 'false');
    field.dir = 'ltr';
    field.readOnly = true;
    field.value = source;
    const close = element('button');
    close.type = 'button';
    close.textContent = '关闭';
    function dismiss() {
      dialog.remove();
      trigger.focus({ preventScroll: true });
    }
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      dismiss();
    });
    close.addEventListener('click', dismiss);
    dialog.append(message, field, close);
    document.body.append(dialog);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else {
      dialog.setAttribute('open', '');
      dialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') dismiss();
      });
    }
    field.focus({ preventScroll: true });
    field.select();
  }

  function mathCopyButton(source) {
    if (!mathCopyStatus) {
      mathCopyStatus = element('div', 'reader-math-copy-status');
      mathCopyStatus.setAttribute('role', 'status');
      document.body.append(mathCopyStatus);
    }
    const button = element('button', 'reader-math-copy');
    button.type = 'button';
    button.title = '复制公式的 LaTeX';
    button.setAttribute('aria-label', button.title);
    button.addEventListener('click', async () => {
      const request = ++mathCopyRequest;
      window.clearTimeout(mathCopyTimer);
      mathCopyStatus.textContent = '';
      try {
        await navigator.clipboard.writeText(source);
      } catch (_) {
        if (request === mathCopyRequest) manualMathCopy(source, button);
        return;
      }
      if (request !== mathCopyRequest) return;
      mathCopyStatus.textContent = '已复制公式的 LaTeX';
      mathCopyTimer = window.setTimeout(() => { mathCopyStatus.textContent = ''; }, 2400);
    });
    return button;
  }

  async function renderMath(scope) {
    const formulas = mathSources(scope);
    if (!formulas.some(formula => formula.source.trim())) return;
    await Promise.all([loadAsset('math-engine.js', 'script'), loadAsset('math-engine.css', 'link')]);
    const copyEnabled = scope === prose && document.documentElement.dataset.formulaCopy !== 'false';
    const followingControls = new Map();
    for (const { node, source, display } of formulas) {
      const latex = source.trim();
      if (!latex) continue;
      const rendered = element('span', display ? 'reader-math reader-math-display' : 'reader-math');
      try {
        window.katex.render(latex, rendered, { displayMode: display, trust: false, maxExpand: 600, maxSize: 24 });
      } catch (_) {
        // Leave the author’s source visible when a formula cannot be rendered.
        continue;
      }
      if (!copyEnabled) {
        node.replaceWith(rendered);
        continue;
      }
      const button = mathCopyButton(source);
      const interactive = node.parentElement?.closest('a[href],button,label,summary');
      if (interactive && scope.contains(interactive)) {
        // A formula inside a link or other control still needs a separate tab stop.
        (followingControls.get(interactive) || interactive).after(button);
        followingControls.set(interactive, button);
        node.replaceWith(rendered);
      } else if (display) {
        const group = element('span', 'reader-math-with-copy');
        group.append(rendered, button);
        node.replaceWith(group);
      } else {
        node.replaceWith(rendered, button);
      }
    }
  }

  function diagramFrame(result) {
    // Mermaid 13 returns SVG. Inspect it in an inert template before embedding it.
    const template = element('template');
    template.innerHTML = result.svg;
    const svg = template.content.querySelector('svg');
    const box = svg?.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number);
    if (box?.length !== 4 || box.some(value => !Number.isFinite(value)) || box[2] <= 0 || box[3] <= 0) {
      throw new Error('Invalid diagram dimensions');
    }
    for (const anchor of svg.querySelectorAll('a')) {
      anchor.removeAttribute('href');
      anchor.removeAttribute('xlink:href');
      anchor.removeAttribute('target');
    }

    const frame = element('iframe');
    frame.title = svg.querySelector('title')?.textContent.trim() || 'Mermaid 图示';
    frame.setAttribute('sandbox', '');
    frame.setAttribute('tabindex', '-1');
    frame.style.width = `${Math.ceil(box[2])}px`;
    frame.style.aspectRatio = `${box[2]} / ${box[3]}`;
    frame.srcdoc = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>html,body{margin:0}svg{display:block;width:100%;height:auto}</style>${svg.outerHTML}</html>`;
    return frame;
  }

  let chartId = 0;
  async function renderDiagrams(scope) {
    const blocks = fencedBlocks('mermaid',scope).filter(node => node.textContent.trim());
    if (!blocks.length) return;
    await loadAsset('diagram-engine.js', 'script');
    const mermaid = window.mermaid;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'stricter',
      imageLabels: false,
      linkSchemes: [],
      theme: 'base',
      themeVariables: { primaryColor: '#dceee8', primaryTextColor: '#192f34', primaryBorderColor: '#719c91', lineColor: '#45696a' }
    });
    for (const [index, block] of blocks.entries()) {
      try {
        const result = await mermaid.render(`cy-mermaid-${++chartId}`, block.textContent.trim());
        const frame = diagramFrame(result);
        const figure = element('figure', 'reader-diagram');
        figure.setAttribute('tabindex', '0');
        figure.setAttribute('aria-label', frame.title);
        figure.append(frame);
        block.replaceWith(figure);
      } catch (_) {
        // Keep the highlighted source in place if any diagram fails.
      }
    }
  }

  window.BlogRender = scope => Promise.allSettled([renderMath(scope), renderDiagrams(scope)]);
  if(!prose)return;
  article.classList.add('reader-ready');
  const outline = articleOutline();
  const refreshProgress = readingProgress(outline);
  function alignHash(){
    if(!location.hash)return;
    let term;
    try {term=decodeURIComponent(location.hash.slice(1));}catch(_){return;}
    const found=outline.find(x=>x.heading.id===term)||outline.find(x=>x.link.textContent===term);
    if(found)found.heading.scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange',alignHash);
  const initialHash=location.hash;
  let moved=false;
  for(const name of ['pointerdown','wheel','touchstart','keydown'])window.addEventListener(name,()=>{moved=true},{once:true,passive:true});
  const align=()=>{if(!moved&&initialHash&&location.hash===initialHash)alignHash()};
  window.addEventListener('load',align,{once:true});
  window.BlogRender(prose).finally(()=>{refreshProgress();align()});
})();
