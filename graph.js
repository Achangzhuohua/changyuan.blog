/* Interactive graph for Chang Zhuohua. Force Graph and D3 ship in force-engine.js. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const stage = $('stage');
  if (!stage) return;
  const clamp = (n, a, b) => Math.max(a, Math.min(b,n));
  const paths = {
    back:'M20 12H4m7-7-7 7 7 7',
    search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 5.5 5.5',
    tune:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h2m4 0h12M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M9 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    full:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
    shrink:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
    fit:'M10 3H5a2 2 0 0 0-2 2v5m11-7h5a2 2 0 0 1 2 2v5M3 14v5a2 2 0 0 0 2 2h5m11-7v5a2 2 0 0 1-2 2h-5m1-9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1m0-14-1 1M6 18l-1 1',
    moon:'M20.6 14A9 9 0 0 1 10 3.4 8.8 8.8 0 1 0 20.6 14Z',
    plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12m0-12L6 18'
  };
  function icon(host,name){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const path=document.createElementNS(svg.namespaceURI,'path');
    for(const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-linejoin':'round','stroke-linecap':'round','stroke-width':1.75,'aria-hidden':'true'})) svg.setAttribute(key,value);
    path.setAttribute('d',paths[name]);svg.append(path);host.replaceChildren(svg);
  }
  document.querySelectorAll('[data-icon]').forEach(n=>icon(n,n.dataset.icon));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse=matchMedia('(pointer: coarse)').matches;
  const ease=reduced?0:230;
  const light=()=>document.documentElement.dataset.mode==='light';
  const isLocal=url=>typeof url==='string' && /^\/(?!\/)/.test(url) && !/[\\\u0000-\u001f]/.test(url);
  const el=(name,text='')=>{ const n=document.createElement(name);n.textContent=text;return n };
  function fail(message) {
    const a=el('a','返回归档');a.href='/archive/';
    $('status').hidden=false;$('status').replaceChildren(message+'　',a);
  }
  function makeNetwork(posts){
    const nodes=[], edges=[], byId=new Map();
    const node=(id,tag,label,url)=>{
      if(!byId.has(id)){
        const item={id,tag,label,url,adj:new Set(), order:nodes.length};
        nodes.push(item);byId.set(id,item);
      }
      return byId.get(id);
    };
    const join=(a,b)=>{
      if(!a || !b || a===b || a.adj.has(b))return;
      a.adj.add(b);b.adj.add(a);
      edges.push({a,b});
    };
    for(const p of posts) if(isLocal(p.url))node(p.url,false,p.title||'未命名文章',p.url);
    for(const p of posts){
      const a=byId.get(p.url);
      if(!a)continue;
      for(const value of p.tags||[]){
        const tag=String(value).trim();
        if(tag)join(a,node('tag:'+tag,true,'#'+tag,'/archive/?tag='+encodeURIComponent(tag)));
      }
      for(const href of p.links||[])join(a,byId.get(href));
    }
    return {nodes,edges};
  }

  function start({posts}){
    const {nodes,edges}=makeNetwork(posts);
    if(!nodes.length){fail('还没有公开文章。');return}
    const F=window.GraphForces;
    const graph=new window.ForceGraph(stage);
    let width=stage.clientWidth, height=stage.clientHeight;
    let locked=null, hover=null, dragging=null, nearOnly=false, showTags=true, showText=true;
    let visible=[], activeEdges=[], ordered=[], fitScale=1, fontSize=15, needsFit=false;
    let colors, lastTime=0, nextAnimation=0, reheatTimeout=0;
    let distance=132, repulsion=780;
    const settings=$('settings'),input=$('lookup'),results=$('results');
    const mainFocus=()=>dragging||locked||hover;
    const linked=(n,a)=>!a || a===n || a.adj.has(n);
    const color=n=>n===locked?colors.gold:n.tag?colors.tag:colors.article;
    const rad=n=>Math.min(17,(n.tag?5.5:8.5)+2.45*Math.sqrt(n.adj.size));
    const visibleNeighbors=n=>[...n.adj].filter(t=>showTags||!t.tag);
    function palette(){
      const css=getComputedStyle(document.documentElement);
      const value = name => css.getPropertyValue('--'+name).trim();
      colors={article:value('article'),tag:value('tag'),paper:value('surface'),text:value('text'),
        edge:value('edge'),link:value('link'),tagText:value('tag-ink'),articleText:value('article-ink'),
        gold:value('gold'),goldText:value('gold-ink'),goldEdge:value('gold-edge')};
      icon($('theme'),light()?'moon':'sun');
    }
    palette();
    // Only repaint while physics or an interaction transition is active.
    function refresh(){
      graph.nodeCanvasObject(drawNode);
    }
    function animate(){
      if(nextAnimation)cancelAnimationFrame(nextAnimation);
      const start=performance.now();
      function frame(now){
        refresh();
        if(!reduced && now-start<320) nextAnimation=requestAnimationFrame(frame);
        else nextAnimation=0;
      }
      nextAnimation=requestAnimationFrame(frame);
    }
    function beforePaint(c,k){
      const focus=mainFocus(),now=performance.now();
      const speed=reduced?1:1-Math.exp(-clamp(now-lastTime,8,40)/54);
      lastTime=now;
      for(const n of visible){
        const target=linked(n,focus)?1:.25;
        n.alpha=(n.alpha??1)+(target-(n.alpha??1))*speed;
        n.focus=(n.focus||0)+((focus===n?1:0)-(n.focus||0))*speed;
        n.r=rad(n)*clamp(Math.pow(k/fitScale,.33),.64,1.65)*(width<550?.83:1)*(1+.27*n.focus);
      }
    }
    function drawEdge(l,c,k){
      const a=l.source,b=l.target, focus=mainFocus(),active=a===focus||b===focus;
      c.save();
      c.lineCap='round';
      c.strokeStyle=active ? (focus===locked?colors.goldEdge:color(focus)) : (!a.tag&&!b.tag?colors.link:colors.edge);
      c.globalAlpha=active?.96:focus?.18:visible.length>80?.43:.78;
      c.lineWidth=(active?2.05:visible.length>80?.95:1.4)/k;
      c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
      c.restore();
    }
    function circle(c,x,y,r){
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);
    }
    function drawNode(n,c,k){
      const r=n.r/k, tint=color(n), active=mainFocus(),neighbor=active&&active.adj.has(n);
      c.save();
      c.globalAlpha=n.alpha;
      circle(c,n.x,n.y,r+1.8/k);
      c.fillStyle=colors.paper;c.fill();
      if(visible.length<120 || neighbor || n===active){
        c.shadowColor=tint+(n===locked?'66':light()?'28':'39');
        c.shadowBlur=window.devicePixelRatio*(n===locked?19:n===active?13:neighbor?9:5);
      }
      c.fillStyle=tint;
      circle(c,n.x,n.y,r);c.fill();c.shadowBlur=0;
      if (n.focus>.04 || neighbor) {
        circle(c,n.x,n.y,r+(4.5+3*n.focus)/k);
        c.strokeStyle=n===locked?colors.goldEdge:tint;c.lineWidth=(1+1.1*n.focus)/k;
        c.globalAlpha=neighbor?.45:n.focus*.94;c.stroke();
      }
      c.restore();
    }

    // Allocate screen-space label positions, keeping the focused neighborhood first.
    function drawLabels(c,k){
      const focus=mainFocus();
      const scale=k/fitScale;
      const base=clamp(fontSize*Math.pow(scale,.23),10,23)*(width<560?.89:1);
      const items=focus?[focus,...visibleNeighbors(focus).filter(v=>visibleSet.has(v)),
        ...ordered.filter(v=>v!==focus&&!focus.adj.has(v))]:ordered;
      const occupied=new Map();
      const cell=48;
      function blocks(b,insert=false){
        for(let x=Math.floor(b[0]/cell);x<=Math.floor(b[2]/cell);x++) {
          for(let y=Math.floor(b[1]/cell);y<=Math.floor(b[3]/cell);y++) {
            const id=x+':'+y;
            let bucket=occupied.get(id);
            if(insert){if(!bucket)occupied.set(id,bucket=[]);bucket.push(b);}
            else if(bucket?.some(a=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1]))return true;
          }
        }
        return false;
      }
      c.save();
      c.scale(1/k,1/k);
      const corner=graph.screen2GraphCoords(0,0);
      const ox=-corner.x*k,oy=-corner.y*k;
      for(const n of visible){
        n.hit=null;
        const r=n.r+4,x=n.x*k,y=n.y*k;
        blocks([x-r,y-r,x+r,y+r],true);
      }
      c.textBaseline='middle';c.textAlign='center';c.lineJoin='round';
      for(const n of items){
        const preferred=n===focus||focus?.adj.has(n);
        if(!showText && !preferred)continue;
        if(!preferred && (scale<.33 || (visible.length>100 && scale<.94 && n.adj.size<2))) continue;
        const x=n.x*k,y=n.y*k;
        if(x+ox<0||x+ox>width||y+oy<0||y+oy>height)continue;
        const size=Math.round(base+(n===focus?2:n.tag?-1:0));
        c.font=(n===focus?'600 ':'500 ')+size+'px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
        let label=n.label;
        const maxWidth=Math.min(width*.47,preferred?320:220);
        if(c.measureText(label).width>maxWidth) {
          let cut=Array.from(label).slice(0,40);
          while(cut.length>1&&c.measureText(cut.join('')+'…').width>maxWidth)cut.pop();
          label=cut.join('')+'…';
        }
        const w=c.measureText(label).width/2,h=size*.55;
        const pad=n.r+(n===focus?14:9);
        let pos;
        const tx=clamp(x,w+10-ox,width-w-10-ox);
        const opts=[[tx,y+pad+h],[tx,y-pad-h],[x+pad+w,y],[x-pad-w,y]];
        for(const [a,b] of opts){
          if(a+ox-w<4 || a+ox+w>width-4 || b+oy-h<4 || b+oy+h>height-4)continue;
          const bounds=[a-w-5,b-h-4,a+w+5,b+h+4];
          if(blocks(bounds))continue;
          blocks(bounds,true);
          pos=[a,b];break;
        }
        if(!pos && n!==focus)continue;
        const [a,b]=pos||opts[0];
        n.hit=[(a-w-3)/k,(b-h-2)/k,(2*w+6)/k,(2*h+4)/k];
        c.globalAlpha=n.alpha;c.strokeStyle=colors.paper;c.lineWidth=5;c.strokeText(label,a,b);
        c.fillStyle=n===locked?colors.goldText:n.tag?colors.tagText:n===focus?colors.articleText:colors.text;
        c.fillText(label,a,b);
      }
      c.restore();
    }
    function paintHit(n,paint,c,k){
      c.fillStyle=paint;
      circle(c,n.x,n.y,Math.max(n.r||10,coarse?23:15)/k);c.fill();
      if(n.hit)c.fillRect(...n.hit);
    }
    let visibleSet=new Set();
    function computeFit(list=visible){
      if(!list.length)return null;
      let xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity;
      for (const n of list){
        xmin=Math.min(xmin,n.x);xmax=Math.max(xmax,n.x);ymin=Math.min(ymin,n.y);ymax=Math.max(ymax,n.y);
      }
      const side=width<560?34:Math.min(130,width*.115);
      const bottom=locked?(width<=790?245:195):(width<560?121:126);
      const top=width<560?103:112;
      const k=clamp(Math.min((width-2*side)/Math.max(95,xmax-xmin),(height-top-bottom)/Math.max(90,ymax-ymin)),.07,3.8);
      return {k,x:(xmin+xmax)/2,y:(ymin+ymax)/2+(bottom-top)/(2*k)};
    }
    function fit(ms=0,updateBase=true){
      const view=computeFit();if(!view)return;
      if (updateBase)fitScale=view.k;
      graph.zoom(view.k,ms).centerAt(view.x,view.y,ms);
      $('zoom').textContent=Math.round(view.k/fitScale*100)+'%';
    }
    function zoomBy(factor){
      graph.zoom(clamp(graph.zoom()*factor,.035,20),ease);
    }
    function updateCounters(){
      $('post-count').textContent=visible.filter(n=>!n.tag).length;
      $('tag-count').textContent=visible.filter(n=>n.tag).length;
    }
    function configure(){
      const aspect=clamp(width/height,.56,2.2);
      graph.d3Force('link',F.forceLink([]).id(n=>n.id).distance(l=>distance*(l.source.tag||l.target.tag?1:1.14)).strength(.38));
      graph.d3Force('charge',F.forceManyBody().strength(-repulsion).distanceMax(900));
      graph.d3Force('center',null);
      graph.d3Force('gravityX',F.forceX(0).strength(.025/aspect));
      graph.d3Force('gravityY',F.forceY(0).strength(.025*aspect));
      graph.d3Force('space',F.forceCollide(n=>rad(n)+29).iterations(2));
    }
    function rebuild(){
      visible=nodes.filter(n=>(showTags||!n.tag) && (!nearOnly||linked(n,locked)));
      visibleSet=new Set(visible);
      ordered=visible.slice().sort((a,b)=>b.adj.size-a.adj.size||Number(a.tag)-Number(b.tag));
      activeEdges=edges.filter(l=>visibleSet.has(l.a)&&visibleSet.has(l.b))
        .map(l=>({source:l.a.id,target:l.b.id}));
      needsFit=true;
      hover=null;
      graph.graphData({nodes:visible,links:activeEdges});
      updateCounters();
    }
    function showFocus(){
      const panel=$('focus');
      panel.hidden=!locked;
      $('hint').hidden=!!locked;
      if(!locked)return;
      const dot=el('i');if(locked.tag)dot.className='mint';
      $('focus-title').replaceChildren(dot,locked.label);
      $('focus-title').title=locked.label;
      $('visit').href=locked.url;
      $('visit').textContent=locked.tag?'查看标签文章 ↗':'打开文章 ↗';
      $('local').textContent=nearOnly?'显示全图':'只看关联';
      $('local').setAttribute('aria-pressed',String(nearOnly));
      const related=visibleNeighbors(locked);
      const list=$('neighbors');list.replaceChildren();
      if(!related.length)list.textContent='暂无可见关联';
      for(const n of related){
        const b=el('button',n.label);b.type='button';b.title=n.label;
        b.onclick=()=>select(n,true);list.append(b);
      }
    }
    function select(n,center=false){
      const update=nearOnly;
      if(!n)nearOnly=false;
      locked=n;hover=null;showFocus();
      if (update)rebuild();
      else if(n){
        const point=graph.graph2ScreenCoords(n.x,n.y);
        if (center||point.x<90||point.x>width-90||point.y>height-240||point.y<110){
          graph.centerAt(n.x,n.y+Math.min(68,height*.11)/graph.zoom(),ease);
        }
      }
      animate();
    }
    function setHover(n){
      if(hover===n)return;
      hover=n;animate();
    }
    // Hit-test current graph coordinates for clicks. The library's hover bitmap
    // is throttled, so it can briefly lag behind a node that was just moved.
    let press=null;
    function pickAt(event){
      const rect=stage.getBoundingClientRect();
      const p=graph.screen2GraphCoords(event.clientX-rect.left,event.clientY-rect.top);
      const k=graph.zoom();
      let nearest=null, min=Infinity, label=null;
      for (const n of visible) {
        const d=Math.hypot(n.x-p.x,n.y-p.y)*k;
        if(d<min&&d<=Math.max((n.r||10)+5,event.pointerType==='touch'?22:15)){
          nearest=n;
          min=d;
        }
        const b=n.hit;
        if(b&&p.x>=b[0]&&p.x<=b[0]+b[2]&&p.y>=b[1]&&p.y<=b[1]+b[3])label=n;
      }
      return nearest||label;
    }
    stage.addEventListener('pointerdown',event=>{
      if(event.button!==0 || event.isPrimary===false){press=null;return}
      press={x:event.clientX,y:event.clientY,id:event.pointerId,node:pickAt(event)};
    },true);
    window.addEventListener('pointermove',event=>{
      if(press && (event.pointerId!==press.id || Math.hypot(event.clientX-press.x,event.clientY-press.y)>6))press=null;
    },true);
    window.addEventListener('pointerup',event=>{
      const start=press;
      press=null;
      if(!start||start.id!==event.pointerId||Math.hypot(event.clientX-start.x,event.clientY-start.y)>6)return;
      const n=start.node;
      select(n===locked?null:n);
    },true);
    stage.addEventListener('dblclick',event=>{
      const n=pickAt(event);
      if(n)location.assign(n.url);
    });
    window.addEventListener('blur',()=>{press=null;setHover(null)});
    graph.width(width).height(height).backgroundColor('transparent')
      .minZoom(.035).maxZoom(20).autoPauseRedraw(true)
      .nodeLabel(()=>null).linkLabel(()=>null).linkPointerAreaPaint(()=>{})
      .nodeCanvasObject(drawNode).nodePointerAreaPaint(paintHit).linkCanvasObject(drawEdge)
      .onRenderFramePre(beforePaint).onRenderFramePost(drawLabels)
      .enablePointerInteraction(true).enableNodeDrag(true).enableZoomInteraction(true).enablePanInteraction(true)
      .showPointerCursor(obj=>!!obj)
      .warmupTicks(reduced?170:70).cooldownTicks(175).cooldownTime(12000)
      .d3AlphaDecay(.032).d3VelocityDecay(.35).d3AlphaMin(0)
      .onEngineTick(()=>{if(needsFit){needsFit=false;fit();}})
      .onZoom(({k})=>{
        $('zoom').textContent=Math.round(k/fitScale*100)+'%';
        $('plus').disabled=k>=19.99;$('minus').disabled=k<=.036;
      })
      .onNodeHover(n=>setHover(n||null))
      .onNodeDrag(n=>{
        press=null;
        if(dragging!==n){dragging=n;graph.d3ReheatSimulation();animate();}
      })
      .onNodeDragEnd(()=>{dragging=null;setHover(null);animate()})
      .onNodeClick(()=>{});
    configure();
    rebuild();
    $('status').hidden=true;
    const canvas=stage.querySelector('canvas');
    canvas.addEventListener('pointerdown',()=>graph.nodePointerAreaPaint(paintHit),true);
    stage.addEventListener('pointerleave',()=>{if(!dragging){setHover(null);graph.enablePointerInteraction(false)}});
    const enable=()=>{if(!graph.enablePointerInteraction())graph.enablePointerInteraction(true)};
    stage.addEventListener('pointerenter',enable);
    stage.addEventListener('pointerdown',enable,true);
    stage.addEventListener('pointercancel',()=>{press=null;dragging=null;setHover(null);animate()});
    const resize=new ResizeObserver(()=>{
      if (stage.clientWidth===width&&stage.clientHeight===height)return;
      width=stage.clientWidth;height=stage.clientHeight;
      graph.width(width).height(height);
      const aspect=clamp(width/height,.56,2.2);
      graph.d3Force('gravityX').strength(.025/aspect);graph.d3Force('gravityY').strength(.025*aspect);
      graph.d3ReheatSimulation();fit();
      clearTimeout(reheatTimeout);reheatTimeout=setTimeout(()=>fit(ease),520);
    });
    resize.observe(stage);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)graph.pauseAnimation();else graph.resumeAnimation()});
    window.addEventListener('pageshow',()=>graph.resumeAnimation());

    $('plus').onclick=()=>zoomBy(1.35);
    $('minus').onclick=()=>zoomBy(1/1.35);
    $('fit').onclick=()=>fit(ease);
    $('zoom').onclick=()=>graph.zoom(fitScale,ease);
    $('dismiss').onclick=()=>select(null);
    $('local').onclick=()=>{nearOnly=!nearOnly;showFocus();rebuild()};
    $('theme').onclick=()=>{
      const value=light()?'dark':'light';document.documentElement.dataset.mode=value;
      try{localStorage.setItem('cy-graph-mode',value)}catch(_){}
      palette();animate();
    };
    const full=$('full');
    if(!document.fullscreenEnabled)full.hidden=true;
    full.onclick=async()=>{
      try {if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
      catch(_){full.hidden=true}
    };
    document.addEventListener('fullscreenchange',()=>{
      const on=!!document.fullscreenElement;
      icon(full,on?'shrink':'full');full.title=on?'退出全屏 (F)':'进入全屏 (F)';
      full.setAttribute('aria-label',full.title);
    });
    function toggleSettings(open){
      settings.hidden=!open;
      $('tune').setAttribute('aria-expanded',String(open));
    }
    $('tune').onclick=()=>toggleSettings(settings.hidden);
    function tune(){
      distance=+$('distance').value;repulsion=+$('repel').value;
      graph.d3Force('link').distance(l=>distance*(l.source.tag||l.target.tag?1:1.14));
      graph.d3Force('charge').strength(-repulsion);
      graph.d3ReheatSimulation();
    }
    $('distance').oninput=$('repel').oninput=tune;
    $('font').oninput=()=>{fontSize=+$('font').value;refresh()};
    $('show-tags').onchange=()=>{
      showTags=$('show-tags').checked;
      if(locked?.tag){locked=null;nearOnly=false}
      showFocus();rebuild();
    };
    $('show-text').onchange=()=>{showText=$('show-text').checked;refresh()};
    $('reset').onclick=()=>{
      showTags=showText=true;
      $('show-tags').checked=$('show-text').checked=true;
      $('distance').value=132;$('repel').value=780;$('font').value=fontSize=15;
      nearOnly=false;select(null);tune();rebuild();
    };

    let matches=[],option=-1;
    function closeSearch(){
      results.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
    }
    function pick(n){
      closeSearch();input.value='';input.blur();
      if(n.tag&&!showTags){showTags=true;$('show-tags').checked=true;rebuild()}
      select(n,true);
    }
    function highlight(index){
      if(!matches.length)return;
      option=(index+matches.length)%matches.length;
      [...results.children].forEach((e,i)=>e.setAttribute('aria-selected',String(i===option)));
      input.setAttribute('aria-activedescendant','match-'+option);
      results.children[option].scrollIntoView({block:'nearest'});
    }
    function search(){
      toggleSettings(false);
      results.hidden=false;input.setAttribute('aria-expanded','true');
      const term=input.value.toLocaleLowerCase().trim();
      matches=nodes.filter(n=>n.label.toLocaleLowerCase().includes(term))
        .sort((a,b)=>b.adj.size-a.adj.size).slice(0,60);
      results.replaceChildren();
      if(!matches.length)results.append(el('p','没有找到匹配的节点'));
      matches.forEach((n,i)=>{
        const button=el('button');button.id='match-'+i;button.type='button';
        button.setAttribute('role','option');button.tabIndex=-1;
        const dot=el('i');if(n.tag)dot.className='mint';
        button.append(dot,el('span',n.label),el('small',n.adj.size+' 个连接'));
        button.onclick=()=>pick(n);results.append(button);
      });
      highlight(0);
    }
    input.onfocus=input.oninput=input.onclick=search;
    input.addEventListener('keydown',e=>{
      if(e.isComposing)return;
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();highlight(option+(e.key==='ArrowDown'?1:-1))}
      if(e.key==='Enter'&&matches[option]){e.preventDefault();pick(matches[option])}
      if(e.key==='Escape'){e.preventDefault();input.value='';closeSearch();input.blur()}
    });
    document.addEventListener('pointerdown',e=>{
      if(!e.target.closest('.lookup')){closeSearch();input.value=''}
      if(!e.target.closest('#settings,#tune'))toggleSettings(false);
    },true);
    document.addEventListener('keydown',e=>{
      if(e.isComposing||e.defaultPrevented||e.target===input)return;
      if(e.key==='Escape'){
        if(!settings.hidden)toggleSettings(false);
        else if(!results.hidden)closeSearch();
        else select(null);
      }
      if(e.key==='/'||((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k')){
        e.preventDefault();input.focus();input.select();return;
      }
      if(e.metaKey||e.ctrlKey||e.altKey||e.target.matches?.('input,button,a'))return;
      if(e.key.toLowerCase()==='f'&&!full.hidden)full.click();
      if(e.key==='+'||e.key==='=')zoomBy(1.3);
      if(e.key==='-')zoomBy(1/1.3);
      if(e.key==='0')fit(ease);
      if(e.key==='Enter'&&locked)location.assign(locked.url);
    });
    if(coarse)$('hint').textContent='拖动节点　·　双指缩放　·　轻触聚焦';
  }
  if(!window.ForceGraph || !window.GraphForces || !window.BlogIndex)fail('图谱组件未能加载。');
  else window.BlogIndex.then(start).catch(err=>{console.error(err);fail('图谱暂时无法加载。')});
})();
