"""Keep a verified same-origin cache for the current Commons slides and reserves."""
import hashlib
import html
import json
import re
import sys
import time
import urllib.parse as parse
import urllib.request as http
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

HERE=Path(__file__).resolve().parent
LIB=HERE/'licenses'
STATE=HERE.parent/'_data'/'scenery.json'
CST=timezone(timedelta(hours=8))
WINDOW=10
AHEAD=2
API='https://commons.wikimedia.org/w/api.php'
CC='https://creativecommons.org/publicdomain/zero/1.0/legalcode.txt'
UA='ChangyuanScenery/2.0 (https://changyuan.blog/; https://github.com/Achangzhuohua/changyuan.blog)'
# The feed uses landscape categories, not a list of fixed image IDs.
PLACES=[
 ('Lake Tekapo','特卡波湖'),('Ha Long Bay','下龙湾'),('Lake Matheson','马瑟森湖'),
 ('Aoraki / Mount Cook','库克山'),('Milford Sound','米尔福德峡湾'),('Doubtful Sound','神奇峡湾'),
 ('Lake Pukaki','普卡基湖'),('Fiordland National Park','峡湾国家公园'),('Lake Wakatipu','瓦卡蒂普湖'),
 ('Teton Range','蒂顿山脉'),('Lake Marian','玛丽安湖'),('Hooker Valley Track','胡克山谷'),
 ('Lake Powell','鲍威尔湖'),('Grand Teton National Park','大提顿国家公园'),
 ('Lake Louise (Alberta)','路易斯湖'),('Peyto Lake','佩托湖'),('Moraine Lake','梦莲湖'),
 ('Matterhorn','马特洪峰'),('Mount Rainier','雷尼尔山'),('Crater Lake','火山口湖'),
 ('Maligne Lake','玛琳湖'),('Vermilion Lakes','朱砂湖群'),('Lake Tahoe','太浩湖'),
 ('Lake Bled','布莱德湖'),('Lake Hawea','哈威亚湖'),('Monument Valley','纪念碑谷'),
 ('Bora Bora','波拉波拉岛'),('Lake Wanaka','瓦纳卡湖'),('West Lake','杭州西湖'),
 ('Grand Prismatic Spring','大棱镜温泉'),('Yosemite Valley','优胜美地山谷'),
 ('Jökulsárlón','冰河湖'),('Kirkjufell','教会山'),('Zabriskie Point','扎布里斯基角'),
 ('Mount Fuji from Lake Kawaguchi','河口湖与富士山'),('Lake Manapouri','马纳波里湖'),
 ('Lake Ohau','奥豪湖'),('Lake Rotoiti (Tasman)','罗托伊蒂湖'),('Lake Te Anau','蒂阿瑙湖'),
 ('Bow Lake (Alberta)','弓湖'),('Lake Gunn','冈恩湖'),('Lake Ōhau','奥豪湖'),
 ('Mount Cook National Park','库克山国家公园'),('Lake Tekapo at night','特卡波湖夜色'),
 ('Sunsets of New Zealand','新西兰日落'),('Lake Rotorua','罗托鲁瓦湖'),('Abel Tasman National Park','亚伯塔斯曼国家公园'),
 ('Lake Alexandrina (New Zealand)','亚历山德里娜湖'),('Lake Wānaka','瓦纳卡湖'),
 ('Lake Hayes','海斯湖'),('Lake Ruataniwha','鲁阿塔尼瓦湖'),('Tasman Glacier','塔斯曼冰川'),
 ('Hạ Long Bay','下龙湾'),('Lake Benmore','本莫尔湖'),('Queenstown, New Zealand','皇后镇'),
 ('Huangshan','黄山'),('Guilin','桂林'),('Zhangjiajie National Forest Park','张家界国家森林公园'),
]
META='License|LicenseShortName|LicenseUrl|Artist|Restrictions|Copyrighted|UsageTerms'
UNSUITABLE=re.compile(r'(?i)\b(?:people|portraits?|persons?|man|wom[ae]n|children|girl|boy|selfie|logo|watermark|nude|naked|couple|tourists?|hikers?|tomb|statue|sculpture|collage|diagram|map|church|drawing|sign|airport|aircraft|crowd|model|logo|skiers?|trailhead|postcard|advertising|bridge|bus|poster|dog|heron|bird|cars?|hotel|military|flag|geese|AI|replica|monument to)\b')
RISK=re.compile(r'(?i)\{\{\s*(?:delete|copyvio|disputed|no permission|no licen[sc]e|speedydelete|wrong licen[sc]e|permission pending|personality rights|consent|trademark|watermark|AI.generated|attribution only|license review needed|derivative|unfree|npd|nld|nsd|own work by original uploader|fop-|otrs pending|do not use)')
CC_TEXT=r'This file is made available under the Creative Commons CC0 1\.0 Universal Public Domain Dedication\..{0,580}?without asking permission\.'
PD_TEXT=r'I, the copyright holder of this work, release this work into the public domain\. This applies worldwide\..{0,430}?required by law\.'
def sha(b):
    return hashlib.sha256(b).hexdigest()
def encode(obj):
    return (json.dumps(obj,ensure_ascii=False,indent=2)+'\n').encode()
def require(ok,reason):
    if not ok: raise ValueError(reason)
def utc():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace('+00:00','Z')
class Plain(HTMLParser):
    def __init__(self):
        super().__init__(); self.parts=[]
    def handle_data(self,data):
        self.parts.append(data)
def plain(value):
    p=Plain(); p.feed(value); p.close()
    return ' '.join(' '.join(p.parts).split()).replace(' .','.').replace(' ,',',')
def trusted(url,hosts):
    u=parse.urlsplit(url)
    return u.scheme=='https' and u.netloc in hosts and not u.fragment
def acceptable_image(url):
    return trusted(url,('thumb.wikimedia.org','upload.wikimedia.org')) and parse.urlsplit(url).path.startswith('/wikipedia/commons/') and not any(c in url for c in '<>"\\\r\n')
class NoRedirect(http.HTTPRedirectHandler):
    def redirect_request(self,*a):return None
def get(url,types,limit=5_000_000):
    req=http.Request(url,headers={'User-Agent':UA})
    with http.build_opener(NoRedirect).open(req,timeout=18) as r:
        require(r.status==200 and r.info().get_content_type() in types,'Unexpected response')
        data=r.read(limit+1)
        require(0<len(data)<=limit,'Invalid response size')
        return data
def api(**params):
    args=dict(action='query',format='json',formatversion=2,maxlag=5)
    args.update(params)
    d=json.loads(get(API+'?'+parse.urlencode(args),['application/json'],8_000_000))
    if 'error' in d: raise OSError('MediaWiki API busy')
    return d
def info_params():
    return dict(iiprop='url|sha1|mime|size|extmetadata|timestamp',iiurlwidth=1920,
                iiextmetadatalanguage='en',iiextmetadatafilter=META)
def status(info):
    fields=info.get('extmetadata',{})
    return {key:plain(fields.get(key,{}).get('value','')) for key in META.split('|')}
def kind(m):
    if m['Restrictions']: return None
    if m['License']=='pd' and m['LicenseShortName']=='Public domain' and m['Copyrighted']=='False':
        return 'Public domain'
    if m['License']=='cc0' and m['LicenseShortName']=='CC0' and re.fullmatch(r'https?://creativecommons\.org/publicdomain/zero/1\.0/(?:deed(?:\.en)?)?',m['LicenseUrl']):
        return 'CC0 1.0'
    return None
def current(records):
    if not records:return set()
    result=api(pageids='|'.join(str(e['page_id']) for e in records.values()),prop='info|imageinfo',**info_params())
    require('continue' not in result and result.get('query',{}).get('pages'),'Incomplete response')
    latest={p['pageid']:p for p in result['query']['pages'] if 'pageid' in p}
    require(set(latest)=={s['page_id'] for s in records.values()}, 'Incomplete page list')
    suspended=set()
    for code,s in records.items():
        page=latest.get(s['page_id'],{})
        if 'missing' in page:
            suspended.add(code)
            continue
        info=(page.get('imageinfo') or [{}])[0]
        require(page.get('title') and page.get('lastrevid') and info.get('sha1') and
                {'Artist','License','LicenseShortName','Copyrighted','Restrictions'}<=set(info.get('extmetadata',{})),
                'Incomplete rights metadata')
        m=status(info)
        if (page.get('title')!=s['title'] or page.get('lastrevid')!=s['page_revision'] or info.get('sha1')!=s['original_sha1']
            or s['license']!=kind(m) or any(m[k]!=s['license_fields'].get(k) for k in ('Artist','License','LicenseUrl','Copyrighted','Restrictions'))):
            suspended.add(code)
    return suspended
def rights(page,caption,cc,cc_ok):
    info=page['imageinfo'][0]
    m=status(info)
    license_name=kind(m)
    if not license_name or (license_name=='CC0 1.0' and not cc_ok): return
    if info['mime']!='image/jpeg' or info['width']<1920 or not 1.35<=info['width']/info['height']<=3.6: return
    if info.get('thumbwidth')!=1920 or not acceptable_image(info['thumburl']): return
    if not acceptable_image(info['url']) or not trusted(info['descriptionurl'],('commons.wikimedia.org',)):return
    if not re.fullmatch('[a-f0-9]{40}',info['sha1']):return
    if datetime.fromisoformat(info['timestamp'].replace('Z','+00:00'))>datetime.now(timezone.utc)-timedelta(days=60):return
    title=page['title']
    if not title.startswith('File:') or UNSUITABLE.search(title.replace('_',' ')) or re.search('[<>{}|\\r\\n]',title): return
    author=m['Artist'].split(' from ')[0].split(' at English Wikipedia')[0].strip()
    if not re.fullmatch(r"[\w .,'’·çー()-]{2,42}",author) or 'unknown' in author.lower() or 'http' in author.lower():return
    rev=page['revisions'][0]
    wiki=rev['slots']['main']['content']
    if RISK.search(wiki):return
    if license_name=='CC0 1.0':
        if not (re.search(r'(?i)\{\{\s*self\s*\|\s*cc-zero\s*[}|]',wiki)
          or (re.search(r'(?i)\{\{\s*cc-zero\s*[}|]',wiki) and re.search(r'(?i)\{\{\s*flickreviewr2?\s*\|\s*status\s*=\s*passed\b',wiki))):return
        pattern=CC_TEXT
    else:
        if not re.search(r'(?i)\{\{\s*pd-self\s*}}',wiki):return
        pattern=PD_TEXT
    parsed=api(action='parse',oldid=rev['revid'],prop='text',disableeditsection=1,uselang='en')['parse']
    if parsed['title']!=title:return
    declaration=re.search(pattern,plain(parsed['text']))
    if not declaration:return
    # Reuse these checked bytes when the candidate enters the rolling window.
    raw=get(info['thumburl'],['image/jpeg'])
    if not (len(raw)>30000 and raw.startswith(b'\xff\xd8\xff') and raw.endswith(b'\xff\xd9')):return
    item=dict(title=title,name=caption,author=author,license=license_name,
      statement=declaration.group(),retrieved_utc=utc(),file_page=info['descriptionurl'],
      page_id=page['pageid'],page_revision=rev['revid'],revision_utc=rev['timestamp'],
      permanent_link=f"https://commons.wikimedia.org/w/index.php?oldid={int(rev['revid'])}",
      original_file=info['url'],original_sha1=info['sha1'],file_version_utc=info['timestamp'],
      used_image_url=info['thumburl'],used_image_sha256=sha(raw),used_image_width=info['thumbwidth'],
      used_image_height=info['thumbheight'],license_fields=m,description_sha256=sha(wiki.encode()),
      rendered_page_sha256=sha(parsed['text'].encode()))
    if license_name=='CC0 1.0':
        item['legal_code']=cc|{'snapshot':'/scenery/licenses/cc0-1.0.txt'}
    return item,raw

def search_pages(category, old, direction):
    args=dict(generator='categorymembers',gcmtitle='Category:'+category,gcmtype='file',
        gcmlimit=50,gcmdir=direction,prop='imageinfo|revisions',rvprop='ids|timestamp|content',rvslots='main',**info_params())
    if old:args.update(old)
    result=api(**args)
    return result.get('query',{}).get('pages',[]),result.get('continue')

def read_archive():
    known={}
    for p in sorted(LIB.glob('p[0-9]*.json')):
        require(re.fullmatch(r'p\d{2,12}',p.stem) and not p.is_symlink(),'Bad proof path')
        data=json.loads(p.read_bytes())
        require(data['permanent_link']=='https://commons.wikimedia.org/w/index.php?oldid='+str(int(data['page_revision'])),'Bad version')
        require(acceptable_image(data['used_image_url']),'Bad image address')
        require(kind(data['license_fields'])==data['license'],'Unrecognized grant')
        require(re.fullmatch(CC_TEXT if data['license']=='CC0 1.0' else PD_TEXT,data['statement']),'Incomplete snapshot')
        known[p.stem]=data
    return known

def eligible_ids(known):
    return {v for p in known.values() for v in (p['page_id'],p['original_sha1'],p['used_image_sha256'])}

def find_new(known, count, state, avoid, cc, cc_ok, images):
    fresh={}
    seen=eligible_ids(known)
    # Remember Commons pagination and move on at the next scheduled run.
    cursor=state.setdefault('cursor',0)
    continues=state.setdefault('continuations',{})
    skipped=0
    for turn in range(min(18,len(PLACES))):
        if len(fresh)>=count:break
        i=cursor%len(PLACES)
        group,caption=PLACES[i]
        cursor+=1
        state['cursor']=cursor
        if caption in avoid and turn<12:continue
        old=continues.get(group)
        try:
            pages,nxt=search_pages(group,old,'asc')
            if nxt:continues[group]=nxt
            else:continues.pop(group,None)
        except (OSError,ValueError,KeyError):
            continues.pop(group,None)
            skipped+=1
            if skipped>=3:break
            continue
        time.sleep(.55)
        errors=0
        for p in pages:
            key='p'+str(p.get('pageid',''))
            if not re.fullmatch(r'p[1-9]\d{4,11}',key) or p['pageid'] in seen or key in known:continue
            if p.get('imageinfo',[{}])[0].get('sha1') in seen:continue
            try:
                data=rights(p,caption,cc,cc_ok)
            except (KeyError,TypeError,ValueError,OSError,IndexError) as failure:
                errors+=1
                print('Candidate skipped:',key,type(failure).__name__)
                if errors>=2:break
                time.sleep(.6)
                continue
            if not data:continue
            data,raw=data
            if data['used_image_sha256'] in seen:continue
            seen.update([data['page_id'],data['original_sha1'],data['used_image_sha256']])
            fresh[key]=data
            images[key]=raw
            print('New photo verified:',key,caption,data['license'])
            avoid.add(caption)
            break
    return fresh

def view(code,item,dt=None):
    result={'id':code,'name':item['name'],'author':item['author'],'license':item['license'],
      'src':item['used_image_url'],'source':item['permanent_link'],'proof':'/scenery/credits/?photo='+code}
    if dt:result['date']=dt
    return result

def cached_file(code):
    # The initial, separately archived collection is never subject to eviction.
    if re.fullmatch(r'p(?:0[1-9]|[12][0-9]|3[0-5])',code):
        return HERE/(code+'.jpg')
    require(re.fullmatch(r'p[1-9][0-9]{4,11}',code),'Unexpected photo identifier')
    return HERE/'rolling'/(code+'.jpg')

def verified_jpeg(raw,record):
    require(30000<len(raw)<=5000000 and raw.startswith(b'\xff\xd8\xff') and raw.endswith(b'\xff\xd9')
            and sha(raw)==record['used_image_sha256'],'JPEG differs from the archived licence record')

def cache_window(old,state,records,images):
    rolling=HERE/'rolling'
    require(not rolling.is_symlink() and (not rolling.exists() or rolling.is_dir()),'Unsafe cache directory')
    codes=[p['id'] for p in state['photos']]+state['reserve']
    require(len(codes)==len(set(codes))<=WINDOW+AHEAD,'Invalid cache window')
    writes={}
    remove=[]
    for code in codes:
        path=cached_file(code)
        record=records[code]
        require(not path.is_symlink(),'Symlink in image cache')
        if path.exists():
            require(path.is_file(),'Expected a cached JPEG file')
            verified_jpeg(path.read_bytes(),record)
            continue
        require(path.parent==rolling,'Missing initial collection image')
        raw=images.get(code)
        if raw is None:
            # Bootstrap previously selected online-only photos, or repair a missing cache.
            address=record['used_image_url']
            require(acceptable_image(address),'Unexpected source host')
            raw=get(address,['image/jpeg'])
        verified_jpeg(raw,record)
        writes[path]=raw
    # Only evict previously managed entries whose bytes still match the proof.
    # Never glob-delete files or touch the initial p01..p35 collection.
    for code in set(old.get('rolling_cache',[]))-set(codes):
        path=cached_file(code)
        require(path.parent==rolling and not path.is_symlink(),'Unsafe eviction path')
        if path.exists():
            require(path.is_file(),'Unexpected cache entry')
            verified_jpeg(path.read_bytes(),records[code])
            remove.append(path)
    state['rolling_cache']=[key for key in codes if cached_file(key).parent==rolling]
    for photo in state['photos']:
        photo['local']='/'+cached_file(photo['id']).relative_to(HERE.parent).as_posix()
    if state['photos']:
        state['fallback']=state['photos'][1] if len(state['photos'])>1 else state['photos'][0]
    print('Homepage:',len(state['photos']),'Reserve:',len(state['reserve']),
          'New cached JPGs:',len(writes),'Expired:',len(remove))
    return writes,remove

def save_cache(writes,remove):
    if writes:(HERE/'rolling').mkdir(exist_ok=True)
    for path,raw in writes.items():
        with path.open('xb') as f:f.write(raw)
    for path in remove:path.unlink()

def plan(old,day,known,blocked,fresh,scan,check):
    # Only the rolling window and its two reserves determine what is shown.
    # Old records stay in the audit trail, never back in the selection pool.
    by_id=known|fresh
    active=[(x['id'],x['date']) for x in old.get('photos',[]) if x['id'] not in blocked]
    queue=[key for key in old.get('reserve',[]) if key not in blocked]+list(fresh)
    if not old.get('version'):
        # One-time expansion of the previous seven-item window, using only
        # the three already approved images directly preceding the oldest.
        dates=[date.fromisoformat(d) for _,d in active]
        if dates:
            oldest=min(dates)
            for i in range(1,4):
                dt=oldest-timedelta(days=i)
                key='p%02d'%(((dt-date(2026,12,29)).days%35)+1)
                if key in known and key not in blocked and key not in [v[0] for v in active]:
                    active.append((key,dt.isoformat()))
    if queue and not any(d==day.isoformat() for _,d in active):
        active.insert(0,(queue.pop(0),day.isoformat()))
    active=active[:WINDOW]
    queue=queue[:AHEAD]
    keys=[key for key,_ in active]+queue
    require(len(keys)==len(set(keys)) and not set(keys)&set(blocked),'Duplicate or suspended image')
    require(len(set(by_id[k]['original_sha1'] for k in keys))==len(keys),'Duplicate source')
    require(set(fresh)<=set(keys),'Unused new archive entry')
    photos=[view(k,by_id[k],d) for k,d in active]
    obj=dict(version=2,photos=photos,reserve=queue,checked=check,skipped=sorted(blocked),scan=scan)
    if photos:obj['fallback']=photos[1] if len(photos)>1 else photos[0]
    return obj

def run():
    require(not LIB.is_symlink() and not STATE.is_symlink() and not STATE.parent.is_symlink(),'Unsafe path')
    today=datetime.now(CST).date()
    old=json.loads(STATE.read_bytes())
    if old['photos']:require(date.fromisoformat(old['photos'][0]['date'])<=today,'Unexpected future date')
    cc=json.loads((LIB/'cc0-source.json').read_bytes())
    require(cc['url']==CC and sha((LIB/'cc0-1.0.txt').read_bytes())==cc['sha256'],'CC0 snapshot integrity failure')
    known=read_archive()
    for item in known.values():
        if item['license']=='CC0 1.0':require(item['legal_code']['sha256']==cc['sha256'],'CC0 text mismatch')
    active_keys=[v['id'] for v in old['photos']]+old.get('reserve',[])
    # Migration also validates the inactive portion of the earlier catalogue.
    check_keys=active_keys if old.get('version') else list(known)
    require(len(check_keys)<=50,'Review unexpectedly large state')
    frozen=set(old.get('skipped',[]))
    check='wikimedia-api'
    try:
        frozen.update(current({k:known[k] for k in check_keys}))
    except (OSError,KeyError,TypeError,ValueError) as e:
        print('::warning::No new picture will be published until current rights are verified:',type(e).__name__)
        return
    if frozen:print('::warning::Suspended IDs are retained for review:',sorted(frozen))
    reserve=[k for k in old.get('reserve',[]) if k not in frozen]
    advance=not any(v.get('date')==today.isoformat() and v['id'] not in frozen for v in old['photos'])
    need=AHEAD+int(advance)-len(reserve)
    scan=old.get('scan',{})
    fresh={}
    images={}
    if need>0:
        try:cc_ok=sha(get(CC,['text/plain'],100000))==cc['sha256']
        except (ValueError,OSError):cc_ok=False
        if not cc_ok: print('::warning::Cannot confirm saved CC0 text. Skipping new CC0 imports.')
        avoid={known[k]['name'] for k in active_keys if k in known}
        fresh=find_new(known,need,scan,avoid,cc,cc_ok,images)
    if len(fresh)<need:print('::warning::Not enough new verified files. Kept earlier entries instead of recycling.')
    result=plan(old,today,known,frozen,fresh,scan,check)
    writes,remove=cache_window(old,result,known|fresh,images)
    print('Beijing',today,'status',check,'new records',list(fresh),'visible',[p['id'] for p in result['photos']],'ready',result['reserve'])
    if '--dry-run' in sys.argv:return
    note=LIB/'README.md'
    require(note.is_file() and not note.is_symlink(),'No license index')
    for key,record in fresh.items():
        dest=LIB/(key+'.json')
        require(not dest.exists() and not dest.is_symlink(),'A snapshot already exists')
        with dest.open('xb') as stream:stream.write(encode(record))
    if fresh:
        with note.open('ab') as stream:
            for key,record in fresh.items():
                stamp=record['retrieved_utc']
                link=record['permanent_link']
                label=record['name']
                grant=record['license']
                stream.write(f'| [{key}]({key}.json) | {label} | {grant} | {stamp} | [取得时的页面]({link}) | [中文详情](https://changyuan.blog/scenery/credits/?photo={key}) |\n'.encode())
    save_cache(writes,remove)
    if STATE.read_bytes()!=encode(result):
        pending=STATE.with_name('.scenery-pending.json')
        with pending.open('xb') as f:f.write(encode(result))
        pending.replace(STATE)
if __name__=='__main__':run()
