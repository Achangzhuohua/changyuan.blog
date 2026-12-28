(() => {
  'use strict';
  const article = document.querySelector('article[data-file]');
  const button = document.getElementById('history-open');
  if (!article || !button || !article.dataset.file.startsWith('_posts/')) return;
  const repo = 'Achangzhuohua/changyuan.blog';
  const path = article.dataset.file;
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  const firstTime = Date.parse(article.dataset.first);
  const el = (tag, className, text) => {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text) n.textContent = text;
    return n;
  };
  const modal=el('dialog','compare-box');
  modal.setAttribute('aria-label','比较公开版本');
  const header=el('div','find-top');
  const close=el('button','find-close','关闭');
  close.type='button';
  close.onclick=()=>modal.close();
  header.append(el('h2','','版本对比'),close);
  const state=el('p','compare-state');
  state.setAttribute('role','status');
  const controls=el('div','compare-controls');
  const diff=el('div','compare-diff');
  const bottom=el('div','compare-footer');
  const back=el('a','','在 GitHub 查看提交记录 ↗');
  back.href='https://github.com/'+repo+'/commits/main/'+encodedPath;
  back.target='_blank'; back.rel='noopener noreferrer';
  bottom.append(back);
  modal.append(header,state,controls,diff,bottom);document.body.append(modal);
  modal.addEventListener('click',e=>{if(e.target===modal)modal.close()});
  button.hidden=false;

  let library, active=0, initialized=false;
  function loadTools() {
    if(window.HistoryTools) return Promise.resolve(window.HistoryTools);
    if(!library)library=new Promise((ok,fail)=>{
      const js=el('script'); js.src='/compare-engine.js';
      js.onload=()=>window.HistoryTools ? ok(window.HistoryTools) : fail();
      js.onerror=fail;
      document.head.append(js);
    }).catch(e=>{library=null;throw e});
    return library;
  }
  async function remote(url) {
    const opts={credentials:'omit',referrerPolicy:'no-referrer'};
    if(typeof AbortSignal!=='undefined' && AbortSignal.timeout)opts.signal=AbortSignal.timeout(14000);
    const r=await fetch(url,opts);
    if(!r.ok)throw new Error('GitHub '+r.status);
    return r;
  }
  const timeLabel=iso=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(iso));
  const versions=new Map();
  async function snapshot(rev){
    if(versions.has(rev.sha)) return versions.get(rev.sha);
    if(!/^[0-9a-f]{40}$/.test(rev.sha)) throw new Error('id');
    const source=await (await remote('https://raw.githubusercontent.com/'+repo+'/'+rev.sha+'/'+encodedPath)).text();
    const match=/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source);
    if(!match)throw new Error('format');
    const data=window.HistoryTools.parse(match[1]);
    if(!data || String(data.published)==='false')return null;
    const lines=['标题  '+(data.title||'')];
    const tags=[data.category,...(Array.isArray(data.tags)?data.tags:[data.tags])].filter(Boolean);
    if(tags.length)lines.push('标签  '+tags.join('、'));
    if(data.folder)lines.push('文件夹  '+data.folder);
    if(data.connections?.length) lines.push('关联  '+[].concat(data.connections).join('、'));
    const text=lines.join('\n')+'\n\n'+source.slice(match[0].length).replace(/\r\n/g,'\n').trimEnd()+'\n';
    versions.set(rev.sha,text);
    return text;
  }
  function display(before,after) {
    diff.replaceChildren();
    if(before===null||after===null){
      state.textContent='所选版本含未公开内容，不展示差异。请选择其他版本。';return;
    }
    if(before===after){
      state.textContent='这两个版本的标题、标签、关联和正文相同。';return;
    }
    if(before.length+after.length>650000){state.textContent='文章较长，请通过下方 GitHub 入口比较。';return}
    const changes=window.HistoryTools.diffLines(before,after,{timeout:900,maxEditLength:3000});
    if(!changes){state.textContent='差异较多，请通过下方 GitHub 入口比较。';return}
    let added=0,removed=0;
    for(const part of changes){
      if(part.added)added+=part.count;
      if(part.removed)removed+=part.count;
      const block=el('div',part.added?'diff-add':part.removed?'diff-remove':'diff-same');
      block.append(el('span','',part.added?'+':part.removed?'−':' '),el('span','',part.value));
      diff.append(block);
    }
    state.textContent='新增 '+added+' 行，删除 '+removed+' 行。时间和修改次数不参与比较。';
    diff.scrollTop=0;
  }
  async function init(){
    const run=++active;
    state.textContent='正在读取公开版本…';
    diff.replaceChildren();controls.replaceChildren();
    try{
      const commits=[];
      const query=new URLSearchParams({path,sha:'main',per_page:'100'});
      for(let page=1;page<=5;page++){
        query.set('page',String(page));
        const part=await (await remote('https://api.github.com/repos/'+repo+'/commits?'+query)).json();
        if(run!==active)return;
        commits.push(...part);
        if(part.length<100 || Date.parse(part.at(-1).commit.committer.date)<=firstTime)break;
      }
      const revisions=commits.filter(row=>
        row.sha!=='0649047416cab6ed7c2b7f8c86953fcb4e977963' &&
        row.commit.message.split('\n')[0]!=='chore: sync blog timestamps' &&
        Date.parse(row.commit.committer.date)>=firstTime
      );
      if(revisions.length<2){state.textContent='目前只有首发版本。下次修改并保存后就可以对比。';return}
      await loadTools();
      if(run!==active)return;
      const select=(caption,index)=>{
        const label=el('label','',caption);
        const input=el('select');
        revisions.forEach((row,i)=>{
          const option=el('option','',timeLabel(row.commit.committer.date)+(i===0?' · 最新':''));
          option.value=String(i);input.append(option);
        });
        input.value=String(index);label.append(input);controls.append(label);return input;
      };
      const oldVersion=select('原版本',1),newVersion=select('对照版本',0);
      async function compare(){
        const request=++active;
        state.textContent='正在比较…';diff.replaceChildren();
        try{
          const texts=await Promise.all([oldVersion,newVersion].map(s=>snapshot(revisions[Number(s.value)])));
          if(request===active)display(...texts);
        }catch(_){if(request===active)state.textContent='这个版本暂时无法读取，请稍后再试或打开 GitHub。'}
      }
      oldVersion.onchange=compare;newVersion.onchange=compare;
      initialized=true;
      await compare();
    }catch(_){if(run===active)state.textContent='暂时无法连接 GitHub，请稍后重试或使用下方链接。'}
  }
  button.onclick=()=>{
    modal.showModal();
    if (!Number(article.dataset.edits)) {
      state.textContent='目前只有首发版本。下次修改并保存后就可以对比。';return;
    }
    if (!initialized) init();
  };
})();
