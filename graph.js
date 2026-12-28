(() => {
  const root = document.getElementById('knowledge-graph');
  if (!root) return;

  const svgNamespace = 'http://www.w3.org/2000/svg';
  const element = (name, className, text) => {
    const node = document.createElement(name);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const svgElement = (name, attributes = {}) => {
    const node = document.createElementNS(svgNamespace, name);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  };

  const title = element('h1', '', '知识图谱');
  const description = element('p', 'kg-description', '沿着标签和文章之间的链接，发现笔记的关联。');
  const header = element('header', 'kg-header');
  header.append(title, description);
  const status = element('p', 'kg-status', '正在载入图谱…');
  status.setAttribute('role', 'status');
  root.replaceChildren(header, status);

  function localURL(value) {
    return typeof value === 'string' && /^\/(?!\/)/.test(value) && !/[\\\u0000-\u001f]/.test(value) ? value : '';
  }

  function makeGraph(posts) {
    const nodes = [];
    const edges = [];
    const articles = new Map();
    const tags = new Map();
    function addNode(kind, label, post) {
      const node = { id: nodes.length, kind, label, post, neighbors: new Set(), x: 0, y: 0 };
      nodes.push(node);
      return node;
    }
    function connect(a, b) {
      if (!b || a === b || a.neighbors.has(b)) return;
      a.neighbors.add(b);
      b.neighbors.add(a);
      edges.push({ a, b, article: a.kind === b.kind });
    }
    for (const post of posts) {
      if (!localURL(post.url) || articles.has(post.url)) continue;
      articles.set(post.url, addNode('post', post.title || '未命名文章', post));
    }
    for (const article of articles.values()) {
      for (const name of article.post.tags || []) {
        if (typeof name !== 'string' || !name.trim()) continue;
        if (!tags.has(name)) tags.set(name, addNode('tag', name));
        connect(article, tags.get(name));
      }
      for (const url of article.post.links || []) connect(article, articles.get(url));
    }
    return { nodes, edges, articles, tags };
  }

  function labelSize(character) {
    return /^[\x20-\x7e]$/.test(character) ? 8 : 15;
  }

  function formatLabel(node) {
    let width = 0;
    let label = '';
    for (const character of node.label) {
      const next = width + labelSize(character);
      if (next > 140) {
        width += 12;
        label += '…';
        break;
      }
      width = next;
      label += character;
    }
    node.labelWidth = Math.max(34, width + 14);
    return label;
  }

  function placeGraph(nodes, edges, aspect) {
    const ranked = [...nodes].sort((a, b) => b.neighbors.size - a.neighbors.size || a.id - b.id);
    if (nodes.length > 120) {
      const columns = Math.ceil(Math.sqrt(nodes.length * aspect));
      const remaining = new Set(ranked);
      let index = 0;
      for (const start of ranked) {
        if (!remaining.delete(start)) continue;
        const queue = [start];
        for (const node of queue) {
          node.x = (index % columns) * 174;
          node.y = Math.floor(index / columns) * 105;
          index += 1;
          for (const neighbor of node.neighbors) {
            if (remaining.delete(neighbor)) queue.push(neighbor);
          }
        }
      }
    } else {
      ranked.forEach((node, index) => {
        const angle = index * Math.PI * (3 - Math.sqrt(5)) - Math.PI / 3;
        const radius = 54 * Math.sqrt(index);
        node.x = Math.cos(angle) * radius * Math.sqrt(aspect);
        node.y = Math.sin(angle) * radius / Math.sqrt(aspect);
        node.dx = 0;
        node.dy = 0;
      });
      for (let step = 0; step < 145; step += 1) {
        for (let i = 0; i < ranked.length; i += 1) {
          const a = ranked[i];
          a.dx -= a.x / aspect * 0.006;
          a.dy -= a.y * aspect * 0.006;
          for (let j = i + 1; j < ranked.length; j += 1) {
            const b = ranked[j];
            const x = (a.x - b.x) || 0.01;
            const y = a.y - b.y;
            const squared = Math.max(25, x * x + y * y);
            const force = 5600 / (squared * Math.sqrt(squared));
            a.dx += x * force;
            a.dy += y * force;
            b.dx -= x * force;
            b.dy -= y * force;
          }
        }
        for (const { a, b } of edges) {
          const x = b.x - a.x;
          const y = b.y - a.y;
          const distance = Math.hypot(x, y) || 1;
          const force = (distance - 126) / distance * 0.045;
          a.dx += x * force;
          a.dy += y * force;
          b.dx -= x * force;
          b.dy -= y * force;
        }
        for (const node of ranked) {
          node.x += node.dx * 0.7;
          node.y += node.dy * 0.7;
          node.dx *= 0.6;
          node.dy *= 0.6;
        }
      }
      for (let step = 0; step < 44; step += 1) {
        let moved = false;
        for (let i = 0; i < ranked.length; i += 1) {
          const a = ranked[i];
          for (let j = i + 1; j < ranked.length; j += 1) {
            const b = ranked[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const overlapX = (a.labelWidth + b.labelWidth) / 2 - Math.abs(dx);
            const overlapY = 62 - Math.abs(dy);
            if (overlapX <= 0 || overlapY <= 0) continue;
            moved = true;
            if (overlapX < overlapY) {
              const shift = (overlapX + 1) / 2 * (dx < 0 ? -1 : 1);
              a.x += shift;
              b.x -= shift;
            } else {
              const shift = (overlapY + 1) / 2 * (dy < 0 ? -1 : 1);
              a.y += shift;
              b.y -= shift;
            }
          }
        }
        if (!moved) break;
      }
    }
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    for (const node of nodes) {
      left = Math.min(left, node.x - node.labelWidth / 2);
      right = Math.max(right, node.x + node.labelWidth / 2);
      top = Math.min(top, node.y - 24);
      bottom = Math.max(bottom, node.y + 36);
    }
    for (const node of nodes) {
      node.x -= (right + left) / 2;
      node.y -= (bottom + top) / 2;
    }
    return { width: right - left, height: bottom - top };
  }

  function icon(type) {
    const paths = { minus: 'M5 10h10', plus: 'M5 10h10m-5-5v10', reset: 'M7 4H4v3m9-3h3v3M4 13v3h3m6 0h3v-3M10 9v2m-1-1h2' };
    const graphic = svgElement('svg', { viewBox: '0 0 20 20', width: 20, height: 20, 'aria-hidden': 'true' });
    graphic.append(svgElement('path', { d: paths[type] }));
    return graphic;
  }

  function render({ nodes, edges, articles, tags }) {
    const shell = element('div', 'kg-grid');
    const map = element('div', 'kg-map');
    const stage = element('div', 'kg-stage');
    const toolbar = element('div', 'kg-toolbar');
    const count = element('p', 'kg-count', `${articles.size} 篇文章 · ${tags.size} 个标签`);
    const controls = element('div', 'kg-controls');
    const canvas = svgElement('svg', { class: 'kg-canvas', role: 'group', 'aria-label': '文章与标签的关系' });
    const scene = svgElement('g');
    const lines = svgElement('g', { 'aria-hidden': 'true' });
    const markers = svgElement('g');
    scene.append(lines, markers);
    canvas.append(scene);
    stage.append(canvas);
    toolbar.append(count, controls);

    const key = element('div', 'kg-legend');
    for (const [name, kind] of [['文章', 'post'], ['标签', 'tag'], ['标签关联', 'edge'], ['文章链接', 'link']]) {
      const item = element('span');
      item.append(element('i', `kg-key kg-key-${kind}`), document.createTextNode(name));
      key.append(item);
    }
    const details = element('aside', 'kg-details');
    details.setAttribute('aria-label', '节点详情');
    const notice = element('p', 'sr-only');
    notice.setAttribute('role', 'status');
    const chooser = element('select', 'kg-chooser');
    chooser.setAttribute('aria-label', '定位图谱节点');
    function addOption(label, value, parent) {
      const option = element('option', '', label);
      option.value = value;
      parent.append(option);
    }
    addOption('选择节点', '', chooser);
    for (const [label, group] of [['文章', articles], ['标签', tags]]) {
      if (!group.size) continue;
      const options = element('optgroup');
      options.label = label;
      for (const node of group.values()) addOption(node.label, node.id, options);
      chooser.append(options);
    }
    const info = element('div', 'kg-info');
    details.append(chooser, info, notice);
    map.append(toolbar, stage, key);
    shell.append(map, details);
    status.replaceWith(shell);

    let selected = null;
    let width = 0;
    let height = 0;
    let fit = 1;
    let zoom = 1;
    let panX = 0;
    let panY = 0;
    let bounds;
    let drag;
    let skipClick = false;
    let aspect;

    function tool(name, type, action) {
      const button = element('button');
      button.type = 'button';
      button.title = name;
      button.setAttribute('aria-label', name);
      button.append(icon(type));
      button.addEventListener('click', action);
      controls.append(button);
      return button;
    }
    const zoomOut = tool('缩小', 'minus', () => changeZoom(1 / 1.3));
    const zoomIn = tool('放大', 'plus', () => changeZoom(1.3));
    tool('重置视图', 'reset', () => {
      panX = panY = 0;
      zoom = 1;
      updateView();
    });

    function updateView() {
      const scale = zoom * fit;
      const maxX = Math.max(0, (bounds.width * scale - width) / 2 + 55);
      const maxY = Math.max(0, (bounds.height * scale - height) / 2 + 55);
      panX = Math.max(-maxX, Math.min(maxX, panX));
      panY = Math.max(-maxY, Math.min(maxY, panY));
      scene.setAttribute('transform', `translate(${width / 2 + panX} ${height / 2 + panY}) scale(${scale})`);
      stage.classList.toggle('kg-pannable', zoom > 1);
      zoomOut.disabled = zoom === 1;
      zoomIn.disabled = zoom === maxZoom();
    }

    function maxZoom() {
      return Math.max(3.5, 1.6 / fit);
    }

    function changeZoom(factor) {
      const next = Math.min(maxZoom(), Math.max(1, zoom * factor));
      panX *= next / zoom;
      panY *= next / zoom;
      zoom = next;
      if (zoom === 1) panX = panY = 0;
      updateView();
    }

    function resize() {
      width = stage.clientWidth || 640;
      height = stage.clientHeight || 445;
      canvas.setAttribute('viewBox', `0 0 ${width} ${height}`);
      const nextAspect = width / height < 0.93 ? 0.7 : 1.5;
      if (nextAspect !== aspect) {
        aspect = nextAspect;
        bounds = placeGraph(nodes, edges, aspect);
        for (const node of nodes) node.marker.setAttribute('transform', `translate(${node.x} ${node.y})`);
        for (const { a, b, line } of edges) {
          line.setAttribute('x1', a.x);
          line.setAttribute('y1', a.y);
          line.setAttribute('x2', b.x);
          line.setAttribute('y2', b.y);
        }
        panX = panY = 0;
      }
      fit = Math.min(1.37, Math.max(1, width - 32) / bounds.width, Math.max(1, height - 34) / bounds.height);
      zoom = Math.min(maxZoom(), zoom);
      updateView();
    }

    function showNode(node) {
      const scale = zoom * fit;
      const x = node.x * scale + panX;
      const y = node.y * scale + panY;
      const padX = node.labelWidth * scale / 2;
      if (Math.abs(x) + padX > width / 2 || Math.abs(y) + 24 * scale > height / 2) {
        panX = -node.x * scale;
        panY = -node.y * scale;
        updateView();
      }
    }

    function articleLink(node, text, className) {
      const link = element('a', className, text);
      link.href = node.post.url;
      return link;
    }

    function relatedList(heading, related, links) {
      if (!related.length) return;
      const list = element('ul', 'kg-related');
      for (const node of related) {
        const item = element('li');
        if (links) {
          item.append(articleLink(node, node.label, 'kg-neighbor'));
        } else {
          const button = element('button', 'kg-chip', node.label);
          button.type = 'button';
          button.addEventListener('click', () => {
            select(node);
            chooser.focus({ preventScroll: true });
          });
          item.append(button);
        }
        list.append(item);
      }
      info.append(element('h3', 'kg-subtitle', heading), list);
    }

    function select(node) {
      selected = node;
      chooser.value = node ? String(node.id) : '';
      for (const current of nodes) {
        current.marker.setAttribute('aria-pressed', String(current === node));
        current.marker.classList.toggle('kg-active', current === node);
        current.marker.classList.toggle('kg-muted', Boolean(node && current !== node && !node.neighbors.has(current)));
      }
      for (const edge of edges) {
        edge.line.classList.toggle('kg-active', Boolean(node && (edge.a === node || edge.b === node)));
        edge.line.classList.toggle('kg-muted', Boolean(node && edge.a !== node && edge.b !== node));
      }
      info.replaceChildren();
      if (!node) {
        info.append(element('h2', '', '探索关联'), element('p', '', '选择一个节点，查看对应文章或同一标签下的文章。放大后可以拖动图谱。'));
        notice.textContent = '';
        return;
      }
      showNode(node);
      const adjacent = [...node.neighbors];
      const relatedPosts = adjacent.filter(neighbor => neighbor.kind === 'post');
      const relatedTags = adjacent.filter(neighbor => neighbor.kind === 'tag');
      const meta = element('p', 'kg-node-type', node.kind === 'tag' ? `标签 · ${relatedPosts.length} 篇文章` : '文章');
      if (node.post?.date) {
        const date = element('time', '', node.post.date);
        date.dateTime = node.post.date;
        meta.append(document.createTextNode(' · '), date);
      }
      info.append(meta, element('h2', '', node.label));
      if (node.post) {
        if (node.post.excerpt) info.append(element('p', 'kg-excerpt', node.post.excerpt));
        info.append(articleLink(node, '阅读文章 →', 'kg-read'));
      }
      relatedList('标签', relatedTags, false);
      relatedList(node.kind === 'tag' ? '同标签文章' : '相连文章', relatedPosts, true);
      notice.textContent = `已选中${node.kind === 'tag' ? '标签' : '文章'} ${node.label}`;
    }

    for (const edge of edges) {
      edge.line = svgElement('line', { class: edge.article ? 'kg-edge kg-link' : 'kg-edge' });
      lines.append(edge.line);
    }
    for (const node of nodes) {
      const marker = svgElement('g', { class: `kg-marker kg-${node.kind}`, role: 'button', tabindex: 0, 'aria-label': `${node.kind === 'tag' ? '标签' : '文章'}：${node.label}` });
      const halo = svgElement('circle', { class: 'kg-halo', r: 19 });
      const hit = svgElement('rect', { class: 'kg-hit', x: -22, y: -22, width: 44, height: 44 });
      const shape = node.kind === 'tag'
        ? svgElement('path', { class: 'kg-symbol', d: 'M0 -7 7 0 0 7 -7 0Z' })
        : svgElement('circle', { class: 'kg-symbol', r: 9 });
      const tooltip = svgElement('title');
      tooltip.textContent = node.label;
      const label = svgElement('text', { class: 'kg-label', y: 29, 'aria-hidden': 'true' });
      label.textContent = formatLabel(node);
      marker.append(tooltip, hit, halo, shape, label);
      marker.addEventListener('click', () => select(node));
      marker.addEventListener('focus', () => showNode(node));
      marker.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          select(node);
        }
      });
      node.marker = marker;
      markers.append(marker);
    }
    chooser.addEventListener('change', () => select(chooser.value === '' ? null : nodes[Number(chooser.value)]));
    canvas.addEventListener('keydown', event => {
      if (event.key === 'Escape' && selected) select(null);
    });
    canvas.addEventListener('click', event => {
      if (!event.target.closest('.kg-marker') && !skipClick && selected) select(null);
    });
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary) return;
      skipClick = false;
      if (zoom === 1 || event.button !== 0 || event.target.closest('.kg-marker')) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, panX, panY };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!skipClick && Math.hypot(dx, dy) < 4) return;
      skipClick = true;
      panX = drag.panX + dx;
      panY = drag.panY + dy;
      updateView();
    });
    canvas.addEventListener('lostpointercapture', event => {
      if (drag?.id === event.pointerId) drag = null;
    });
    resize();
    select(null);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(stage);
    else window.addEventListener('resize', resize);
  }

  Promise.resolve(window.BlogIndex).then(index => {
    const graph = makeGraph(index.posts);
    if (graph.nodes.length) render(graph);
    else status.textContent = '有文章发布后，图谱会显示文章和标签。';
  }).catch(() => {
    status.textContent = '暂时无法载入图谱，请稍后重试。';
    if (!status.isConnected) root.replaceChildren(header, status);
  });
})();
