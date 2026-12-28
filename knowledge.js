(() => {
  'use strict';
  const indexURL = document.currentScript.dataset.index;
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
  const key = value => plain(value).normalize('NFKC').toLowerCase();
  const pathKey = href => {
    try {
      const url = new URL(href, location.href);
      if (url.origin !== location.origin) return '';
      return decodeURIComponent(url.pathname).replace(/\/index\.html$/,'/').replace(/\/+$/, '');
    } catch (_) { return ''; }
  };
  const wiki = /\[\[([^[\]\n]{1,400})\]\]/g;

  function compile(data) {
    const byFile = new Map(), byURL = new Map(), byTitle = new Map();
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
      const post = {...item, tags, folder:folderURLs.get(item.folderKey)||'', links:[], incoming:[], headings:[]};
      if(!Array.isArray(post.activity)||!post.activity.length){
        const day=post.date.replaceAll('.','-');
        post.activity=[{day,publishes:1,edits:0}];
      }
      byFile.set(post.path,post);
      byURL.set(pathKey(post.url),post);
      const id=key(post.title);
      byTitle.set(id,byTitle.has(id) ? null : post);
      return post;
    });
    function resolve(text) {
      const [raw, caption] = text.split('|',2);
      const [id, hash] = raw.trim().split('#',2);
      const post = byFile.get(id) || byTitle.get(key(id)) || (id.startsWith('/') && byURL.get(pathKey(id)));
      if (post) return {post, caption:plain(caption) || post.title, href:post.url+(hash?'#'+encodeURIComponent(hash):'')};
    }
    for (const post of posts) {
      const template=el('template');
      template.innerHTML=post.html || '';
      const root=template.content;
      root.querySelectorAll('script,style,iframe,noscript,object').forEach(n=>n.remove());
      const ids=new Set();
      for(const heading of root.querySelectorAll('h2,h3,h4')){
        const title=plain(heading.textContent);
        if(!title||heading.closest('[hidden]'))continue;
        const base=heading.id||title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu,'-').replace(/^-|-$/g,'')||'section';
        let id=base;
        for(let suffix=2;ids.has(id);suffix++)id=base+'-'+suffix;
        ids.add(id);
        post.headings.push({title,id,level:Number(heading.tagName[1]),url:post.url+'#'+encodeURIComponent(id)});
      }
      const linked=new Set();
      const add=p=>{if (p && p!==post) linked.add(p.url)};
      for (const ref of post.connections || []) add(byFile.get(ref));
      for (const link of root.querySelectorAll('a[href]')) {
        try {
          const href = new URL(link.getAttribute('href'),new URL(post.url,location.origin));
          add(byURL.get(pathKey(href)));
        } catch (_) {}
      }
      for (const node of root.querySelectorAll('p,li,div,h1,h2,h3,h4,td,br')) node.append(' ');
      const readText=()=>Array.from(root.childNodes,n=>n.textContent||'').join(' ');
      post.text=plain(readText());
      post.excerpt=post.text.slice(0,100);
      const spaced=post.text.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu,' $& ');
      post.words=(spaced.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)||[]).length;
      post.minutes=Math.max(1,Math.ceil(post.words/350));
      root.querySelectorAll('code,pre,a,kbd,samp').forEach(n=>n.remove());
      for (const match of readText().matchAll(wiki)) add(resolve(match[1])?.post);
      post.links=[...linked];
    }
    for (const post of posts) {
      for (const target of post.links) byURL.get(pathKey(target))?.incoming.push(post.url);
    }
    return {posts,folders,byURL,resolve};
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
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    const nodes=[];
    while(walker.nextNode()) {
      const text=walker.currentNode;
      if(text.data.includes('[[') && !text.parentElement.closest('pre,code,a,script,style,kbd,samp,.katex,svg')) nodes.push(text);
    }
    for(const node of nodes){
      const parts=document.createDocumentFragment();
      let pos=0;
      for(const match of node.data.matchAll(wiki)){
        const target=index.resolve(match[1]);
        if(!target) continue;
        parts.append(node.data.slice(pos,match.index),anchor(target.href,target.caption,'wiki-link'));
        pos=match.index+match[0].length;
      }
      if(pos){parts.append(node.data.slice(pos));node.replaceWith(parts)}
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

  function installSearch(){
    const open=document.getElementById('open-search');
    if(!open) return;
    const dialog=el('dialog','find-box');
    dialog.setAttribute('aria-label','全文搜索');
    const form=el('div','find-top');
    const input=el('input');
    input.placeholder='搜索标题、正文或标签';
    input.setAttribute('aria-label','全文搜索');
    input.type='search';input.autocomplete='off';
    const close=el('button','find-close','关闭');
    close.type='button';close.addEventListener('click',()=>dialog.close());
    const state=el('div','find-state');
    state.setAttribute('role','status');
    const results=el('div','find-results');
    form.append(input,close);dialog.append(form,state,results);document.body.append(dialog);
    let rows, step=0;
    const highlight=(node,text,terms)=>{
      const q=terms.filter(Boolean).map(s=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&'));
      if(!q.length){node.textContent=text;return}
      let pos=0;
      for (const m of text.matchAll(new RegExp(q.join('|'),'giu'))) {
        node.append(text.slice(pos,m.index),el('mark','',m[0]));
        pos=m.index+m[0].length;
      }
      node.append(text.slice(pos));
    };
    function render(){
      if (!rows) return;
      const query=key(input.value);
      const terms=query.split(' ').filter(Boolean).slice(0,10);
      const matches=rows.filter(row=>terms.every(t=>row.keys.includes(t))).map(row=>{
        const rank=terms.reduce((n,t)=>n+(row.title.includes(t)?5:row.labels.includes(t)?3:1),0);
        return {post:row.post,rank};
      }).sort((a,b)=>b.rank-a.rank);
      state.textContent=query?'找到 '+matches.length+' 篇文章':'最近发布';
      results.replaceChildren();step=0;
      const show=()=>{
        results.querySelector('button')?.remove();
        const stop=Math.min(matches.length,step+25);
        for(;step<stop;step++){
          const post=matches[step].post;
          const link=anchor(post.url,'','find-result');
          const title=el('strong');
          highlight(title,post.title,terms);
          const tags=el('small','',[post.date,...post.tags.map(t=>'#'+t)].join('　'));
          const sample=el('p');
          const place=terms.map(t=>key(post.text).indexOf(t)).filter(n=>n>=0).sort((a,b)=>a-b)[0]||0;
          const start=Math.max(0,place-34),end=start+115;
          highlight(sample,(start?'…':'')+post.text.slice(start,end)+(post.text.length>end?'…':''),terms);
          link.append(title,tags,sample);results.append(link);
        }
        if (step<matches.length) {
          const more=el('button','find-close','再看 25 篇');
          more.addEventListener('click',show);results.append(more);
        }
      };
      if(matches.length) show();
      else results.append(el('p','empty','换个关键词试试。'));
      results.scrollTop=0;
    }
    function start(){
      if(!dialog.open)dialog.showModal();
      input.focus();input.select();
      if(rows){render();return}
      state.textContent='正在载入索引…';
      getIndex().then(({posts})=>{
        rows=posts.map(post=>({
          post,title:key(post.title),labels:key(post.tags.join(' ')),
          keys:key([post.title,...post.tags,post.text].join(' '))
        }));render();
      }).catch(()=>{state.textContent='索引暂时无法载入，请关闭后重试。'});
    }
    input.addEventListener('input',render);
    input.addEventListener('keydown',e=>{
      if(e.isComposing) return;
      if(e.key==='Enter')results.querySelector('a')?.click();
      if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('a')?.focus()}
    });
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
    open.hidden=false;open.addEventListener('click',start);
    document.addEventListener('keydown',e=>{
      if(e.defaultPrevented || e.isComposing || document.querySelector('dialog[open]'))return;
      if(((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')||
        (e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.target.closest?.('input,textarea,select,[contenteditable]'))){
        e.preventDefault();start();
      }
    });
  }
  installSearch();
})();
