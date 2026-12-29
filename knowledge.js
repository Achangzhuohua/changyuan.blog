(() => {
  'use strict';
  const script = document.currentScript;
  const indexURL = script.dataset.index;
  const fuzzySearch = document.documentElement.dataset.fuzzySearch !== 'false';
  const wikiLinks = document.documentElement.dataset.wikiLinks !== 'false';
  const el = (name, cls, text) => {
    const node = document.createElement(name);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  };
  const anchor = (href, title, cls) => {
    const node = el('a', cls, title);
    node.href = href;
    return node;
  };
  const plain = s => String(s || '').replace(/\s+/g, ' ').trim();
  const normalizeLiteral = text => text.normalize('NFKC').toLowerCase();
  const key = value => normalizeLiteral(plain(value));
  const pathKey = href => {
    try {
      const url = new URL(href, location.href);
      if (url.origin !== location.origin) return '';
      return decodeURIComponent(url.pathname).replace(/\/index\.html$/,'/').replace(/\/+$/, '');
    } catch (_) { return ''; }
  };
  const wikiSyntax = /\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$\$[\s\S]+?(?<!\\)\$\$|(?<![\\$])\$(?=\S)[^$\n]+?(?<=\S)(?<!\\)\$(?![\d$])|(?<!\\)\[\[([^[\]\n]{1,400})\]\]/g;
  const wikiExcluded = 'pre,code,a,script,style,kbd,samp,textarea,svg,math,.math,.katex,.MathJax,mjx-container,.reader-math-source,[hidden]';
  function* wikiNodes(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.data.includes('[[') || node.parentElement?.closest(wikiExcluded)) continue;
      const matches = Array.from(node.data.matchAll(wikiSyntax)).filter(match => match[1]);
      if (matches.length) yield {node, matches};
    }
  }

  function articleHeadings(root, post) {
    const owners = new Map();
    for (const node of root.querySelectorAll('[id]')) {
      if (node.id && !owners.has(node.id)) owners.set(node.id, node);
    }
    for (const heading of root.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
      const title = plain(heading.textContent);
      if (!title || heading.closest('[hidden]')) continue;
      const level = Number(heading.tagName[1]);
      let id = heading.id;
      if (!id || owners.get(id) !== heading) {
        // The reader creates anchors for its outline levels. Other levels need a native ID.
        if (level < 2 || level > 4) continue;
        const base = id || key(title).replace(/[^\p{L}\p{N}\p{M}]+/gu, '-').replace(/^-|-$/g, '') || 'section';
        id = base;
        for (let suffix = 2; owners.has(id); suffix++) id = base + '-' + suffix;
        owners.set(id, heading);
      }
      post.headings.push({title, id, level, url:post.url + '#' + encodeURIComponent(id)});
    }
    return owners;
  }

  function compile(data) {
    const byFile = new Map(), byURL = new Map(), byName = new Map(), anchors = new Map();
    const folderURLs = new Map(data.folders.map(folder => [folder.path,folder.url]));
    const folders = data.folders.map(f => ({...f, parent:folderURLs.get(f.parentKey)||''}));
    const parentMap=new Map(folders.map(f=>[f.url,f]));
    for(const f of [...folders].sort((a,b)=>a.path.localeCompare(b.path))){
      let node=f;
      const visited=new Set();
      while(node?.parent){
        if(visited.has(node.url)){node.parent='';break}
        visited.add(node.url);
        node=parentMap.get(node.parent);
      }
    }
    const posts = data.posts.map(item => {
      const tags = [...new Set([item.category,...(item.tags || [])].filter(Boolean)
        .flatMap(s=>String(s).split(/[,，、]/)).map(plain).filter(Boolean))];
      const aliases = Array.isArray(item.aliases) ? item.aliases.filter(alias => typeof alias === 'string').map(plain).filter(Boolean) : [];
      const post = {...item, tags, aliases, folder:folderURLs.get(item.folderKey)||'', links:[], incoming:[], headings:[]};
      if(!Array.isArray(post.activity)||!post.activity.length){
        const day=post.date.replaceAll('.','-');
        post.activity=[{day,publishes:1,edits:0}];
      }
      byFile.set(post.path,post);
      byURL.set(pathKey(post.url),post);
      for (const name of [post.title, ...aliases].map(key).filter(Boolean)) {
        if (!byName.has(name)) byName.set(name, new Set());
        byName.get(name).add(post);
      }
      return post;
    });
    function inspectReference(text, current) {
      const separator = text.indexOf('|');
      const raw = separator === -1 ? text : text.slice(0, separator);
      const caption = separator === -1 ? '' : plain(text.slice(separator + 1));
      const hash = raw.indexOf('#');
      const name = plain(hash === -1 ? raw : raw.slice(0, hash));
      let section = hash === -1 ? '' : plain(raw.slice(hash + 1));
      try { section = decodeURIComponent(section); } catch (_) {}
      const names = byName.get(key(name));
      let post = name ? byFile.get(name) : current;
      if (!post && /^(?:\/|https?:\/\/)/i.test(name)) post = byURL.get(pathKey(name));
      if (!post && names?.size > 1) return {error:'文章名称重复，请使用文章路径'};
      if (!post && names?.size === 1) [post] = names;
      if (!post || (!name && !section)) return {error:'未找到文章'};
      if (!section) return {post, caption:caption || post.title, href:post.url};

      const headings = post.headings.filter(heading => key(heading.title) === key(section));
      if (headings.length > 1) return {error:'小节名称重复，请使用小节锚点'};
      const id = anchors.get(post)?.has(section) ? section : headings[0]?.id;
      if (!id) return {error:'未找到小节'};
      return {post, caption:caption || (name ? post.title : headings[0]?.title || section), href:post.url + '#' + encodeURIComponent(id)};
    }

    function resolve(text, current, diagnostics = false) {
      const result = inspectReference(text, current);
      return diagnostics || result.post ? result : undefined;
    }
    const references = new Map();
    for (const post of posts) {
      const template=el('template');
      template.innerHTML=post.html || '';
      const root=template.content;
      root.querySelectorAll('script,style,iframe,noscript,object').forEach(n=>n.remove());
      anchors.set(post, new Set(articleHeadings(root, post).keys()));
      const links = [...root.querySelectorAll('a[href]')]
        .filter(link => !link.closest('pre,code,kbd,samp,[hidden]'))
        .map(link => link.getAttribute('href'));
      const mentions = [];
      if (wikiLinks) {
        for (const {matches} of wikiNodes(root)) for (const match of matches) mentions.push(match[1]);
      }
      references.set(post, {links, mentions});
      for (const node of root.querySelectorAll('p,li,div,h1,h2,h3,h4,td,br')) node.append(' ');
      post.text=plain(Array.from(root.childNodes,n=>n.textContent||'').join(' '));
      post.excerpt=post.text.slice(0,100);
      const spaced=post.text.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu,' $& ');
      post.words=(spaced.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)||[]).length;
      post.minutes=Math.max(1,Math.ceil(post.words/350));
    }
    for (const post of posts) {
      const {links, mentions} = references.get(post);
      const linked = new Set();
      const add = target => { if (target && target !== post) linked.add(target.url); };
      for (const ref of Array.isArray(post.connections) ? post.connections : []) add(byFile.get(ref));
      for (const link of links) {
        try {
          const href = new URL(link, new URL(post.url, location.href));
          add(byURL.get(pathKey(href)));
        } catch (_) {}
      }
      for (const mention of mentions) add(resolve(mention, post)?.post);
      post.links=[...linked];
    }
    for (const post of posts) {
      for (const target of post.links) byURL.get(pathKey(target))?.incoming.push(post.url);
    }
    return {posts,folders,byURL,resolve,search:(query, options) => searchPosts(posts, query, options)};
  }

  let cached;
  function getIndex() {
    if (!cached) cached = fetch(indexURL,{credentials:'omit'}).then(r=>{
      if (!r.ok) throw new Error('索引暂不可用');
      return r.json();
    }).then(compile).catch(error=>{cached=null;throw error});
    return cached;
  }
  Object.defineProperty(window,'BlogIndex',{configurable:true,get:getIndex});
  function references(index) {
    const root=document.querySelector('article.reading .prose');
    const current=index.byURL.get(pathKey(location.href));
    if(!root || !current) return;
    if (wikiLinks) {
      for (const {node, matches} of [...wikiNodes(root)]) {
        const parts = document.createDocumentFragment();
        let pos = 0;
        for (const match of matches) {
          const target = index.resolve(match[1], current, true);
          const link = target.post ? anchor(target.href, target.caption, 'wiki-link') : el('span', 'wiki-unresolved', match[0]);
          if (target.error) link.append(el('small', 'wiki-note', '（' + target.error + '）'));
          parts.append(node.data.slice(pos, match.index), link);
          pos = match.index + match[0].length;
        }
        parts.append(node.data.slice(pos));
        node.replaceWith(parts);
      }
    }
    const refs=document.getElementById('linked-notes');
    if(!refs) return;
    function links(title,urls){
      if(!urls.length) return;
      const section=el('section');
      section.append(el('h2','',title));
      const list=el('ul');
      for(const url of urls){
        const post=index.byURL.get(pathKey(url));
        if (!post) continue;
        const li=el('li');li.append(anchor(post.url,post.title));list.append(li);
      }
      section.append(list);refs.append(section);
    }
    links('本文关联',current.links);
    links('引用本文',current.incoming);
    const connected = new Set([current.url,...current.links,...current.incoming]);
    const related=index.posts.filter(p=>!connected.has(p.url)).map(p=>({
      post:p,score:p.tags.filter(t=>current.tags.includes(t)).length
    })).filter(item=>item.score).sort((a,b)=>b.score-a.score);
    links('同标签阅读',related.slice(0,3).map(x=>x.post.url));
    refs.hidden=!refs.children.length;
  }
  if(document.querySelector('article.reading .prose')) getIndex().then(references).catch(()=>{});

  const fold = text => text.normalize('NFKD').toLowerCase().replace(/(\p{Script=Latin})\p{M}+/gu, '$1');
  const han = /^\p{Script=Han}+$/u;
  const makeField = (text, weight, initials = 2, normalize = fold) => ({text, value:normalize(text), weight, initials, normalize});
  function searchRows(posts) {
    return posts.map(post => {
      const title = makeField(post.title, 48);
      const body = makeField(post.text, 15, 4);
      const fields = [
        title,
        ...post.aliases.map(alias => makeField(alias, 39)),
        ...post.tags.map(tag => makeField(tag, 33)),
        ...post.headings.map(heading => makeField(heading.title, 27)),
        body
      ];
      return {post, title, body, fields};
    });
  }

  function loadPinyin() {
    return new Promise((resolve, reject) => {
      const source = new URL(script.src || indexURL, location.href);
      const url = new URL('pinyin.min.js', source);
      url.search = source.search;
      if (url.origin !== location.origin) { reject(new Error('拼音索引暂不可用')); return; }
      const loader = el('script');
      loader.src = url.href;
      loader.addEventListener('load', () => {
        const data = window.BlogPinyinData;
        loader.remove();
        if (!Array.isArray(data)) { reject(new Error('拼音索引暂不可用')); return; }
        const dictionary = new Map();
        for (const [sounds, chars] of data) {
          const readings = sounds.split(',');
          for (const char of chars) dictionary.set(char, readings);
        }
        resolve(dictionary);
      }, {once:true});
      loader.addEventListener('error', () => {
        loader.remove();
        reject(new Error('拼音索引暂不可用'));
      }, {once:true});
      document.head.append(loader);
    });
  }

  let cachedPinyin;
  function getPinyin() {
    if (!cachedPinyin) cachedPinyin = loadPinyin().catch(error => {
      cachedPinyin = undefined;
      throw error;
    });
    return cachedPinyin;
  }

  function getHanRuns(field) {
    if (!field.hanRuns) field.hanRuns = Array.from(field.value.matchAll(/\p{Script=Han}+/gu));
    return field.hanRuns;
  }

  // Each remaining offset represents a possible reading of the characters seen so far.
  function pinyinEnd(sounds, start, query) {
    let positions = new Set([0]);
    for (let i = start; i < sounds.length && positions.size; i++) {
      const next = new Set();
      for (const offset of positions) for (const sound of sounds[i]) {
        if (!query.startsWith(sound, offset)) continue;
        let end = offset + sound.length;
        if (query[end] === "'") end++;
        if (end === query.length) return i + 1;
        next.add(end);
      }
      positions = next;
    }
  }

  function phoneticHit(field, query, dictionary) {
    if (!field.romanized) {
      field.romanized = getHanRuns(field).map(run => {
        const offsets = [run.index];
        const sounds = [];
        for (const char of run[0]) {
          sounds.push(dictionary.get(char) || []);
          offsets.push(offsets[offsets.length - 1] + char.length);
        }
        return {offsets, sounds};
      });
    }
    let initials;
    for (const {offsets, sounds} of field.romanized) {
      for (let start = 0; start < sounds.length; start++) {
        if (!sounds[start].some(sound => sound[0] === query[0])) continue;
        const end = pinyinEnd(sounds, start, query);
        if (end !== undefined) return {start:offsets[start], end:offsets[end], quality:0.78};
        if (initials || query.length < field.initials || start + query.length > sounds.length) continue;
        let count = 1;
        while (count < query.length && sounds[start + count].some(sound => sound[0] === query[count])) count++;
        if (count === query.length) initials = {start:offsets[start], end:offsets[start + count], quality:0.59};
      }
    }
    return initials;
  }

  function withinOneEdit(query, candidate) {
    if (Math.abs(query.length - candidate.length) > 1) return false;
    let i = 0;
    while (i < query.length && query[i] === candidate[i]) i++;
    if (query.length < candidate.length) return query.slice(i) === candidate.slice(i + 1);
    if (query.length > candidate.length) return query.slice(i + 1) === candidate.slice(i);
    if (query.slice(i + 1) === candidate.slice(i + 1)) return true;
    return query[i] === candidate[i + 1] && query[i + 1] === candidate[i] &&
      query.slice(i + 2) === candidate.slice(i + 2);
  }

  function nearbyHit(field, term) {
    const {literal} = term;
    if (term.han) {
      for (const length of [literal.length, literal.length - 1, literal.length + 1]) {
        for (const run of getHanRuns(field)) {
          for (let i = 0; i + length <= run[0].length; i++) {
            const candidate = run[0].slice(i, i + length);
            if (withinOneEdit(literal, candidate)) {
              const start = run.index + i;
              return {start, end:start + length};
            }
          }
        }
      }
    }
    if (term.word) {
      field.words ||= Array.from(field.value.matchAll(/[\p{Script=Latin}\p{N}]+/gu));
      for (const part of field.words) {
        if (withinOneEdit(literal, part[0])) return {start:part.index, end:part.index + part[0].length};
      }
    }
  }

  function termHit(field, term, dictionary) {
    const {literal, roman} = term;
    const start = field.value.indexOf(literal);
    if (start !== -1) return {start, end:start + literal.length, quality:1};
    if (dictionary && roman) {
      const hit = phoneticHit(field, roman, dictionary);
      if (hit) return hit;
    }
    const nearby = nearbyHit(field, term);
    if (nearby) return {...nearby, quality:0.43};
  }

  function makeTerms(values) {
    return values.map(value => {
      const literal = fold(value);
      const roman = value.normalize('NFD').replace(/u\u0308/gu, 'v').replace(/\p{M}/gu, '').replaceAll('’', "'");
      return {
        literal,
        roman:roman.length >= 2 && roman.length <= 60 && /^[a-z]+(?:'[a-z]+)*$/.test(roman) ? roman : '',
        han:literal.length >= 3 && han.test(literal),
        word:literal.length >= 4 && /^\p{Script=Latin}[\p{Script=Latin}\p{N}]*$/u.test(literal)
      };
    }).filter(term => term.literal);
  }

  function findPosts(rows, terms, phrase, dictionary) {
    if (!terms.length) return rows.map(({post, title, body}) => ({post, title, body, titleHits:[], bodyHits:[]}));
    const matches = [];
    for (const row of rows) {
      const {post, title, body, fields} = row;
      const titleHits = [], bodyHits = [];
      let rank = 0, matched = 0;
      for (const term of terms) {
        let best = 0;
        for (const field of fields) {
          const hit = termHit(field, term, dictionary);
          if (!hit) continue;
          if (field === title) titleHits.push(hit);
          if (field === body) bodyHits.push(hit);
          const exactField = hit.quality === 1 && field.value === term.literal;
          best = Math.max(best, field.weight * hit.quality + (exactField ? 9 : 0));
        }
        if (!best) break;
        matched++;
        rank += best;
      }
      if (matched !== terms.length) continue;
      if (title.value === phrase) rank += 24;
      else if (title.value.includes(phrase)) rank += 12;
      if (terms.length > 1 && body.value.includes(phrase)) rank += 4;
      matches.push({post, title, body, titleHits, bodyHits, rank});
    }
    return matches.sort((a, b) => b.rank - a.rank);
  }

  function basicRows(posts) {
    return posts.map(post => ({
      post,
      title:makeField(plain(post.title), 5, 2, normalizeLiteral),
      body:makeField(post.text, 1, 2, normalizeLiteral),
      labels:key(post.tags.join(' ')),
      value:key([post.title, ...post.tags, post.text].join(' '))
    }));
  }

  function basicMatches(rows, terms) {
    const hits = (field, limit) => terms.flatMap(term => {
      const matches = [];
      for (let start = field.value.indexOf(term); start !== -1; start = field.value.indexOf(term, start + term.length)) {
        matches.push({start, end:start + term.length, quality:1});
        if (matches.length === limit) break;
      }
      return matches;
    });
    return rows.filter(row => terms.every(term => row.value.includes(term))).map(row => {
      const titleHits = hits(row.title, 12), bodyHits = hits(row.body, 1);
      const rank = terms.reduce((sum, term) => sum + (row.title.value.includes(term) ? 5 : row.labels.includes(term) ? 3 : 1), 0);
      return {...row, titleHits, bodyHits, rank};
    }).sort((a, b) => b.rank - a.rank);
  }

  const rowCache = new WeakMap();
  function rowsFor(posts) {
    if (!rowCache.has(posts)) rowCache.set(posts, fuzzySearch ? searchRows(posts) : basicRows(posts));
    return rowCache.get(posts);
  }

  function readQuery(value) {
    const query = key(String(value ?? '').slice(0, 160));
    const values = [...new Set(query.split(fuzzySearch ? /[\s,，、]+/u : ' ').filter(Boolean))].slice(0, 10);
    return {query, terms:fuzzySearch ? makeTerms(values) : values};
  }

  async function searchPosts(posts, value, {limit = 25} = {}) {
    const rows = rowsFor(posts);
    const {query, terms} = readQuery(value);
    const dictionary = fuzzySearch && terms.some(term => term.roman) ? await getPinyin().catch(() => null) : null;
    const matches = fuzzySearch ? findPosts(rows, terms, fold(query), dictionary) : basicMatches(rows, terms);
    return matches.slice(0, limit).map(match => match.post);
  }

  function originalHits(field, hits) {
    if (!hits.length || (field.value === field.text.toLowerCase() && field.value.length === field.text.length)) return hits;
    if (!field.offsets) {
      const starts = [], ends = [];
      for (const match of field.text.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
        const length = field.normalize(match[0]).length;
        for (let i = 0; i < length; i++) {
          starts.push(match.index);
          ends.push(match.index + match[0].length);
        }
      }
      field.offsets = {starts, ends};
    }
    return hits.map(hit => ({...hit, start:field.offsets.starts[hit.start], end:field.offsets.ends[hit.end - 1]}));
  }

  function addHighlights(node, text, hits, start = 0, end = text.length) {
    let cursor = start;
    const ranges = [];
    for (const hit of [...hits].sort((a, b) => a.start - b.start || b.end - a.end)) {
      if (hit.end <= start || hit.start >= end) continue;
      const range = {start:Math.max(start, hit.start), end:Math.min(end, hit.end)};
      const previous = ranges[ranges.length - 1];
      if (previous && range.start < previous.end) previous.end = Math.max(previous.end, range.end);
      else ranges.push(range);
    }
    if (start) node.append('…');
    for (const range of ranges) {
      node.append(text.slice(cursor, range.start), el('mark', '', text.slice(range.start, range.end)));
      cursor = range.end;
    }
    node.append(text.slice(cursor, end));
    if (end < text.length) node.append('…');
  }

  function excerpt(node, field, hits) {
    const ranges = originalHits(field, hits);
    let best = null, bestScore = 0;
    for (const range of ranges) {
      const score = ranges.reduce((sum, other) => sum + (
        other.start >= range.start && other.start - range.start < 80 ? other.quality : 0
      ), 0);
      if (score > bestScore || (score === bestScore && range.start < best?.start)) {
        best = range;
        bestScore = score;
      }
    }
    const start = Math.max(0, (best?.start || 0) - 26);
    addHighlights(node, field.text, ranges, start, start + 115);
  }

  function installSearch(){
    const open=document.getElementById('open-search');
    if(!open) return;
    const dialog=el('dialog','find-box');
    dialog.setAttribute('aria-label','全文搜索');
    const form=el('div','find-top');
    const input=el('input');
    input.placeholder=fuzzySearch ? '搜索标题、正文、标签或拼音' : '搜索标题、正文或标签';
    input.setAttribute('aria-label','全文搜索');
    input.type='search';input.autocomplete='off';input.maxLength=160;
    const close=el('button','find-close','关闭');
    close.type='button';close.addEventListener('click',()=>dialog.close());
    const state=el('div','find-state');
    state.setAttribute('role','status');
    const results=el('div','find-results');
    form.append(input,close);dialog.append(form,state,results);document.body.append(dialog);
    let rows, dictionary, pinyinTask, timer, pinyinLoading=false;
    function render(){
      if (!rows) return;
      const {query,terms}=readQuery(input.value);
      if (fuzzySearch && !pinyinTask && terms.some(term => term.roman)) {
        pinyinLoading=true;
        pinyinTask=getPinyin().then(data=>{dictionary=data},()=>{}).then(()=>{
          pinyinLoading=false;
          if (dialog.open) render();
        });
      }
      const matches=fuzzySearch ? findPosts(rows,terms,fold(query),dictionary) : basicMatches(rows,terms);
      const awaitingPinyin=pinyinLoading && terms.some(term => term.roman);
      state.textContent=query ? '找到 '+matches.length+' 篇文章' : '最近发布';
      if (awaitingPinyin) state.textContent+=' · 正在载入拼音索引…';
      results.replaceChildren();
      let step=0;
      const show=()=>{
        results.querySelector('button')?.remove();
        const stop=Math.min(matches.length,step+25);
        for(;step<stop;step++){
          const {post,title,body,titleHits,bodyHits}=matches[step];
          const link=anchor(post.url,'','find-result');
          const heading=el('strong');
          addHighlights(heading,title.text,originalHits(title,titleHits));
          const tags=el('small','',[post.date,...post.tags.map(tag=>'#'+tag)].join('　'));
          const sample=el('p');
          excerpt(sample,body,bodyHits);
          link.append(heading,tags,sample);results.append(link);
        }
        if (step<matches.length) {
          const more=el('button','find-close','再看 25 篇');
          more.addEventListener('click',show);results.append(more);
        }
      };
      if(matches.length) show();
      else if (!awaitingPinyin) results.append(el('p','empty','换个关键词试试。'));
      results.scrollTop=0;
    }
    function start(){
      if(!dialog.open) {
        dialog.showModal();
        if (!dictionary && !pinyinLoading) pinyinTask=undefined;
      }
      input.focus();input.select();
      if(rows){render();return}
      state.textContent='正在载入索引…';
      getIndex().then(({posts})=>{
        rows=rowsFor(posts);
        render();
      }).catch(()=>{state.textContent='索引暂时无法载入，请关闭后重试。'});
    }
    function schedule(){
      clearTimeout(timer);
      timer=setTimeout(render,45);
    }
    input.addEventListener('compositionend',schedule);
    input.addEventListener('input',e=>{if(!e.isComposing) schedule()});
    input.addEventListener('keydown',e=>{
      if(e.isComposing) return;
      if(e.key==='Enter'||e.key==='ArrowDown'){
        clearTimeout(timer);
        render();
      }
      if(e.key==='Enter')results.querySelector('a')?.click();
      if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('a')?.focus()}
    });
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
    open.hidden=false;open.addEventListener('click',start);
    document.addEventListener('keydown',e=>{
      if(e.defaultPrevented || e.isComposing || document.querySelector('dialog[open]'))return;
      const commandShortcut=(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k';
      if(commandShortcut&&document.querySelector('.studio-command-open:not([hidden])'))return;
      if(commandShortcut||
        (e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.target.closest?.('input,textarea,select,[contenteditable]'))){
        e.preventDefault();start();
      }
    });
  }
  installSearch();
})();
