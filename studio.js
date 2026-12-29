/* Chang Zhuohua · navigation, reading tools and link previews */
(() => {
  'use strict';
  const $=sel=>document.querySelector(sel), all=sel=>[...document.querySelectorAll(sel)];
  const body=document.body, article=$('main article.reading[data-file]');
  const graph=!!$('#knowledge-graph');
  const explore=$('.explore-menu');
  const wander=$('[data-wander]');
  if(explore){
    document.addEventListener('click',event=>{
      if(!explore.contains(event.target)||event.target.closest('.explore-links a'))explore.open=false;
    });
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&explore.open){explore.open=false;explore.querySelector('summary').focus()}
    });
    explore.addEventListener('focusout',event=>{if(event.relatedTarget&&!explore.contains(event.relatedTarget))explore.open=false});
  }
  const key=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
  const text=(tag,content='',cls='')=>{const n=document.createElement(tag);n.textContent=content;if(cls)n.className=cls;return n};
  const btn=(label,fn,cls='')=>{const b=text('button',label,cls);b.type='button';b.addEventListener('click',fn);return b};
  const link=(url,caption,cls='')=>{
    const a=text('a',caption,cls);
    if(typeof url==='string'&&/^\/(?!\/)/.test(url)&&!/[\\\u0000-\u001f]/.test(url))a.href=url;
    return a;
  };
  const svg=(path)=>{
    const n=document.createElementNS('http://www.w3.org/2000/svg','svg');
    for(const [k,v] of Object.entries({'viewBox':'0 0 24 24',width:19,height:19,fill:'none',stroke:'currentColor','stroke-width':1.75,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true}))n.setAttribute(k,v);
    const p=document.createElementNS(n.namespaceURI,'path');p.setAttribute('d',path);n.append(p);return n;
  };
  const icons={tree:'M3 4h18v16H3zM10 4v16M6 8h1m-1 4h1m-1 4h1',cmd:'M8.5 8.5h7v7h-7zM8.5 8.5H6a2.5 2.5 0 1 1 2.5-2.5v2.5M15.5 8.5V6A2.5 2.5 0 1 1 18 8.5h-2.5M15.5 15.5H18a2.5 2.5 0 1 1-2.5 2.5v-2.5M8.5 15.5V18A2.5 2.5 0 1 1 6 15.5h2.5',
    folder:'M3 7V5h7l3 3h8v11H3z',doc:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h5'};
  function modal(title, cls) {
    const panel=text('dialog','','desk '+cls);
    panel.setAttribute('aria-label',title);
    const head=text('div','','desk-head');
    const close=btn('×',()=>panel.close(),'desk-x');close.setAttribute('aria-label','关闭');
    head.append(text('strong',title),close);panel.append(head);
    panel.addEventListener('click',e=>{if(e.target===panel)panel.close()});
    body.append(panel);return panel;
  }
  const normalizeHash=s=>{try{return decodeURIComponent(s.replace(/^#/,''))}catch(_){return s}};
  const target=(p,slug)=>{
    const raw=normalizeHash(slug||'');
    return p?.headings.find(h=>h.id===raw)||p?.headings.find(h=>key(h.title)===key(raw));
  };
  const summary=(post)=>post.words.toLocaleString('zh-CN')+' 字 · 约 '+post.minutes+' 分钟';
  const localURL=s=>{
    try{const u=new URL(s,location.href);return u.origin===location.origin?decodeURIComponent(u.pathname).replace(/\/$/,''):null}catch(_){return null}
  };
  // Public, aggregated counts only. Never include credentials, fragments or queries.
  const counter=$('[data-view-path]');
  if(counter && location.origin==='https://changyuan.blog' && window.top===window.self &&
    !navigator.globalPrivacyControl && navigator.doNotTrack!=='1' && window.doNotTrack!=='1'){
    const showViews=async()=>{
      const path=counter.dataset.viewPath.replace(/\/+$/,'')||'/';
      if(!/^\/(?!\/)/.test(path))return;
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),7000);
      try{
        const response=await fetch('https://stats.changyuan.blog:9443/counter/'+encodeURIComponent(path)+'.json',{
          credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal
        });
        if(!response.ok&&response.status!==404)return;
        const record=await response.json();
        const digits=String(record.count??'').replace(/[,\s]/g,'');
        if(!/^\d+$/.test(digits)||!Number.isSafeInteger(Number(digits)))return;
        if(!response.ok&&digits!=='0')return;
        counter.textContent='阅读 '+Number(digits).toLocaleString('zh-CN')+' 次';
        counter.title='GoatCounter 累计访问次数，统计可能延迟更新';
        counter.hidden=false;
      }catch(_){/* Reading stays available when the counter cannot be reached. */}
      finally{clearTimeout(timer)}
    };
    showViews();
  }
  let choosing=false;
  async function visitRandom(){
    if(!wander||choosing)return;
    choosing=true;
    const label=wander.textContent;
    wander.textContent='正在选择…';
    try{
      const {posts}=await window.BlogIndex;
      const here=localURL(location.href);
      const eligible=posts.filter(p=>p.randomEnabled!==false&&localURL(p.url)&&localURL(p.url)!==here);
      if(!eligible.length){wander.textContent='暂无其他文章';return}
      let history=[];
      try{const used=JSON.parse(sessionStorage.getItem('cy-wander')||'[]');if(Array.isArray(used))history=used}catch(_){}
      let choices=eligible.filter(p=>!history.includes(p.path));
      if(!choices.length){
        choices=eligible.filter(p=>p.path!==history.at(-1));
        if(!choices.length)choices=eligible;
        history=[];
      }
      const chosen=choices[Math.floor(Math.random()*choices.length)];
      try{sessionStorage.setItem('cy-wander',JSON.stringify([...history,chosen.path].slice(-128)))}catch(_){}
      if(explore)explore.open=false;
      location.assign(chosen.url);
    }catch(_){wander.textContent='暂时无法打开'}
    finally{
      choosing=false;
      if(wander.textContent==='正在选择…')wander.textContent=label;
      else { if(explore)explore.open=true;setTimeout(()=>{wander.textContent=label},2300); }
    }
  }
  if(wander){wander.hidden=false;wander.addEventListener('click',visitRandom)}
  function headingLinks(post,cls){
    const details=text('details','',cls);
    details.append(text('summary','小节 · '+post.headings.length));
    const list=text('ul');
    for(const h of post.headings){
      const li=text('li');li.style.setProperty('--depth',String(h.level-2));
      li.append(link(h.url,h.title));list.append(li);
    }
    details.append(list);
    return details;
  }
  function bookLinks(index){
    const byPath=new Map(index.posts.map(p=>[p.path,p]));
    for(const li of all('#chapters li[data-path]')){
      const p=byPath.get(li.dataset.path);
      if(!p?.headings.length)continue;
      const a=li.querySelector('a'), h=target(p,li.dataset.heading);
      if(h&&a){
        a.href=h.url;a.append(text('small',' › '+h.title));
      }
      li.append(headingLinks(p,'jump-list'));
    }
  }
  const directory=modal('知识目录','desk-tree');
  const treeSearch=text('input');treeSearch.type='search';treeSearch.placeholder='查找文件夹、文章或小节';
  treeSearch.setAttribute('aria-label',treeSearch.placeholder);
  const treeTools=text('div','','desk-tree-tools'),treeRoot=text('div','','desk-scroll');
  const toggleTree=btn('展开全部',()=>{
    const expand=toggleTree.textContent==='展开全部';
    for(const d of treeRoot.querySelectorAll('details'))d.open=expand;
    toggleTree.textContent=expand?'收起全部':'展开全部';
  });
  treeTools.append(text('small',''),toggleTree);directory.append(treeSearch,treeTools,treeRoot);
  let directoryData;
  function renderTree(){
    if(!directoryData)return;
    const {posts,folders}=directoryData;
    const term=key(treeSearch.value);
    const here=localURL(location.href);
    const children=new Map(),contents=new Map();
    const add=(map,k,it)=>{ if(!map.has(k))map.set(k,[]);map.get(k).push(it) };
    for(const f of folders)add(children,f.parent||'',f);
    for(const p of posts)add(contents,p.folder||'',p);
    const visited=new Set();
    function draw(where,level,showAll){
      const list=text('ul');
      for(const f of children.get(where)||[]){
        if(visited.has(f.url))continue;visited.add(f.url);
        const found=showAll||key(f.title).includes(term);
        const sub=draw(f.url,level+1,found);
        if(!found&&!sub.children.length)continue;
        const row=text('li'),d=text('details','','kn-folder'),s=text('summary');
        const title=link(f.url,f.title);
        if(localURL(f.url)===here)title.setAttribute('aria-current','page');
        const total=text('small',String((contents.get(f.url)||[]).length));
        total.title='直接收录的文章';
        s.append(svg(icons.folder),title,total);
        d.append(s,sub);d.open=!!term||level===0||!!d.querySelector('[aria-current]');row.append(d);list.append(row);
      }
      for(const p of contents.get(where)||[]){
        if(!showAll&&term&&!key(p.title+' '+p.tags.join(' ')+' '+p.headings.map(h=>h.title).join(' ')).includes(term))continue;
        const row=text('li','','kn-post'),a=link(p.url,p.title);
        a.prepend(svg(icons.doc));if(localURL(p.url)===here)a.setAttribute('aria-current','page');
        row.append(a);
        if(p.headings.length){
          const entries=headingLinks(p,'jump-list');
          entries.open=!!term||localURL(p.url)===here;row.append(entries);
        }
        list.append(row);
      }
      return list;
    }
    treeTools.firstElementChild.textContent=folders.length+' 个文件夹 · '+posts.length+' 篇文章';
    toggleTree.textContent='展开全部';
    const items=draw('',0,!term);
    treeRoot.replaceChildren(items.children.length?items:text('p','没有匹配的条目。','desk-empty'));
  }
  async function openTree(){
    directory.showModal();treeSearch.value='';treeSearch.focus();
    treeRoot.replaceChildren(text('p','正在加载…','desk-empty'));
    try{directoryData=await window.BlogIndex;renderTree()}
    catch(_){treeRoot.replaceChildren(link('/archive/','目录暂时无法加载，前往归档'))}
  }
  treeSearch.oninput=renderTree;
  directory.addEventListener('click',e=>{if(e.target.closest('a'))directory.close()});
  function bind(sel,icon,fn){
    for(const button of all(sel)){button.append(svg(icon));button.hidden=false;button.onclick=fn}
  }
  bind('.studio-tree-open',icons.tree,openTree);

  // Reading settings are local to this browser. They never modify the article.
  const focusBtn=$('#focus-reading');
  const settingsKey='chang-reading-style';
  let isReading=false;
  function setupReading(){
    const bar=text('div','','focus-bar');
    bar.setAttribute('role','group');bar.setAttribute('aria-label','沉浸阅读设置');
    const options=text('div','','focus-options');
    const fonts=text('select');fonts.setAttribute('aria-label','正文字体');
    const choices={sans:'黑体',serif:'宋体',kai:'楷体'};
    for(const [v,name] of Object.entries(choices)){
      const o=text('option',name);o.value=v;fonts.append(o);
    }
    const size=text('input'),width=text('input');
    let pref={};
    try{pref=JSON.parse(localStorage.getItem(settingsKey)||'{}')||{}}catch(_){}
    fonts.value=Object.hasOwn(choices,pref.font)?pref.font:'serif';
    const setting=(label,input,min,max,step,value)=>{
      const row=text('label',label);input.type='range';input.min=min;input.max=max;input.step=step;
      input.value=value;row.append(input,text('output'));options.append(row)
    };
    options.append(fonts);setting('字号',size,15,28,1,pref.size||20);setting('宽度',width,490,940,30,pref.width||700);
    function apply(){
      const family={sans:'var(--sans)',serif:'var(--serif)',kai:'KaiTi,STKaiti,Kaiti SC,var(--serif)'}[fonts.value];
      article.style.setProperty('--focus-font',family);
      article.style.setProperty('--focus-size',size.value+'px');
      article.style.setProperty('--focus-width',width.value+'px');
      size.nextElementSibling.textContent=size.value;
      width.nextElementSibling.textContent=width.value;
      try {localStorage.setItem(settingsKey,JSON.stringify({font:fonts.value,size:size.value,width:width.value}))}catch(_){}
    }
    options.oninput=apply;options.hidden=true;
    const styleBtn=btn('排版',()=>{options.hidden=!options.hidden;styleBtn.setAttribute('aria-expanded',String(!options.hidden))});
    const leave=btn('退出阅读',()=>toggleReading(false));
    bar.append(styleBtn,btn('明暗',()=>$('#mode').click()),leave,options);body.append(bar);bar.hidden=true;
    function toggleReading(value){
      const headings=[...article.querySelectorAll('h1,.prose > *')];
      const at=headings.find(n=>n.getBoundingClientRect().bottom>55);
      const before=at?.getBoundingClientRect().top;
      isReading=value;bar.hidden=!value;options.hidden=true;styleBtn.setAttribute('aria-expanded','false');
      if(value)apply();
      body.classList.toggle('focus-mode',value);
      if(at&&window.scrollY>100)window.scrollBy({top:at.getBoundingClientRect().top-before,behavior:'instant'});
      else if(value)window.scrollTo(0,0);
      if(value)styleBtn.focus({preventScroll:true});else focusBtn.focus({preventScroll:true});
    }
    focusBtn.onclick=()=>toggleReading(!isReading);
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&isReading&&!$('dialog[open]')){
        if(!options.hidden)styleBtn.click();else toggleReading(false);
      }
    });
  }
  if(focusBtn&&article)setupReading();
  if(article||$('#book')){
    window.BlogIndex.then(index=>{
      if(article){
        const p=index.posts.find(p=>p.path===article.dataset.file);
        if(p)$('#reading-info').textContent=summary(p);
      }
      if($('#book'))bookLinks(index);
    }).catch(()=>{});
  }

  // Global commands and article navigation. All results are built from published pages.
  const command=modal('快捷指令','desk-command');
  const query=text('input');
  query.type='search';query.placeholder='输入功能、标题或正文关键词';query.autocomplete='off';
  query.setAttribute('aria-label',query.placeholder);
  const choices=text('div','','desk-scroll');
  command.append(query,choices);
  const commands=[];
  function action(label,fn,shortcut=''){commands.push({label,fn,shortcut})}
  function go(label,url){action(label,()=>location.assign(url))}
  action('打开知识目录',openTree,'B');
  if(wander)action('随机漫游 · 随机读一篇',visitRandom);
  if($('.explore-links a[href="/learn/"]'))go('学习路线','/learn/');
  if($('.explore-links a[href="/gallery/"]'))go('风景画廊','/gallery/');
  if($('#open-search'))action('全文搜索',()=>$('#open-search').click(),'/');
  if(focusBtn)action('切换沉浸阅读',()=>focusBtn.click(),'R');
  if($('[data-share]'))action('制作分享卡片',()=>$('[data-share]').click());
  if($('[data-pdf]'))action(article?'导出文章 PDF':'导出文件夹 PDF',()=>$('[data-pdf]').click());
  if($('#history-open'))action('比较历史版本',()=>$('#history-open').click());
  go('网站首页','/');go('归档和标签','/archive/');go('创作足迹 · 数据统计与热力图','/insights/');
  go('知识时间轴','/insights/#insights-timeline-title');go('知识图谱','/graph/');go('关于','/about/');
  action('切换明暗主题',()=>$('#mode, #theme')?.click());
  let library,active=0;
  let searchRevision=0;
  function showResults(search, ranked){
    const revision=++searchRevision;
    const term=key(search);active=0;
    choices.replaceChildren();
    const items=commands.filter(c=>key(c.label).includes(term));
    const add=(label,fn,note,caption)=>{
      const row=btn('',()=>{command.close();fn()});
      const col=text('span',label);
      if(caption)col.append(text('small',caption));
      row.append(col);if(note)row.append(text('kbd',note));choices.append(row);
    };
    for(const item of items)add(item.label,item.fn,item.shortcut);
    if(library&&term){
      const matches=ranked||library.posts.filter(p=>key(p.title+' '+p.tags.join(' ')+' '+p.text).includes(term));
      for (const p of matches.slice(0,30))add(p.title,()=>location.assign(p.url),'文章',p.date);
      for (const f of library.folders.filter(f=>key(f.title).includes(term)).slice(0,12))add(f.title,()=>location.assign(f.url),'文件夹');
      if(!ranked&&typeof library.search==='function'){
        library.search(term,{limit:30}).then(ordered=>{
          if(command.open&&revision===searchRevision&&key(query.value)===term&&document.activeElement===query)showResults(search,ordered);
        }).catch(()=>{});
      }
    }
    if(!choices.children.length) choices.append(text('p','没有匹配结果','desk-empty'));
    else choices.firstElementChild.classList.add('chosen');
    choices.scrollTop=0;
  }
  function openCommands(){
    if($('dialog[open]'))return;
    command.showModal();query.value='';query.focus();showResults('');
    window.BlogIndex.then(index=>{library=index;if(command.open&&query.value)showResults(query.value)}).catch(()=>{});
  }
  bind('.studio-command-open',icons.cmd,openCommands);
  query.oninput=()=>showResults(query.value);
  query.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    const n=choices.querySelectorAll('button');if(!n.length)return;
    if(e.key==='Enter'){e.preventDefault();n[active].click();return}
    if(!['ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();n[active].classList.remove('chosen');
    active=(active+(e.key==='ArrowUp'?-1:1)+n.length)%n.length;
    n[active].classList.add('chosen');n[active].scrollIntoView({block:'nearest'});
  });
  document.addEventListener('keydown',e=>{
    if(e.isComposing||e.defaultPrevented||e.repeat||$('dialog[open]'))return;
    const k=e.key.toLowerCase();
    if((e.metaKey||e.ctrlKey)&&k==='k'){
      e.preventDefault();e.stopPropagation();openCommands();return;
    }
    if(e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('input,textarea,select,[contenteditable]'))return;
    if(k==='b'){e.preventDefault();openTree()}
    else if(k==='r'&&focusBtn){e.preventDefault();focusBtn.click()}
    else if(k==='?'){e.preventDefault();openCommands()}
  },true);

  if(graph || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const preview=text('aside','','peek');
  preview.hidden=true;preview.setAttribute('aria-hidden','true');
  let hot=null,timer;
  function hide(){
    hot=null;clearTimeout(timer);preview.hidden=true;
  }
  async function prepare(a){
    try{
      const index=await window.BlogIndex;
      const url=new URL(a.href,location.href);
      const p=index.byURL.get(localURL(url.href));
      if(!p||hot!==a||!a.isConnected)return;
      const h=target(p,url.hash);
      const start=h?Math.max(0,p.text.indexOf(h.title)):0;
      preview.replaceChildren(text('small',p.date+'　·　'+summary(p)),text('strong',p.title));
      const snippet=p.text.slice(start,start+125);
      if(snippet)preview.append(text('p',snippet+(p.text.length>start+125?'…':'')));
      (a.closest('dialog')||body).append(preview);
      preview.hidden=false;
      const r=a.getBoundingClientRect(),b=preview.getBoundingClientRect();
      const clamp=(a,max)=>Math.max(10,Math.min(a,max-10));
      const left=clamp(r.left,window.innerWidth-b.width);
      const top=clamp(r.bottom+12+b.height<=window.innerHeight-8?r.bottom+12:r.top-b.height-12,window.innerHeight-b.height);
      Object.assign(preview.style,{left:left+'px',top:top+'px'});
    } catch(_){hide()}
  }
  function enter(e){
    const a=e.target.closest?.('a[href]');
    if(!a||a===hot||!a.closest('main,.desk,.find-box')||a.closest('.reader-outline')||!localURL(a.href))return;
    if(localURL(a.href)===localURL(location.href)&&!new URL(a.href).hash)return;
    hide();hot=a;timer=setTimeout(()=>prepare(a),260);
  }
  document.addEventListener('mouseover',enter);
  document.addEventListener('focusin',enter);
  for(const type of ['mouseout','focusout'])document.addEventListener(type,e=>{
    if(hot&&hot.contains(e.target)&&!hot.contains(e.relatedTarget))hide();
  });
  for(const type of ['resize','scroll','blur','pagehide'])window.addEventListener(type,hide,true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});
})();
