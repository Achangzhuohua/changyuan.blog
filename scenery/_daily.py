"""Rotate only checked, immutable Commons copies. A network response never becomes page content."""
import argparse
from datetime import date, datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import re
import sys
import urllib.parse
import urllib.request

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CST = timezone(timedelta(hours=8))
WINDOW = 7
API = 'https://commons.wikimedia.org/w/api.php'

def require(ok, message):
    if not ok:
        raise ValueError(message)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def dump(obj):
    return (json.dumps(obj, ensure_ascii=False, indent=2) + '\n').encode()

def copy_at(path, expected):
    require(path.is_file() and not path.is_symlink(), 'Missing regular file: '+path.name)
    data = path.read_bytes()
    require(digest(data) == expected, 'Snapshot changed: '+path.name)
    return data

def load_pool():
    catalog = json.loads((HERE/'catalog.json').read_bytes())
    archive=HERE/'licenses'
    require(not archive.is_symlink(), 'Unexpected archive location')
    copy_at(archive/'cc0-1.0.txt', catalog['cc0_sha256'])
    photos = {}
    hashes = set()
    for row in catalog['records']:
        code = row['id']
        require(re.fullmatch(r'p[0-9]{2,4}', code) and code not in photos, 'Invalid ID')
        entry = json.loads(copy_at(archive/(code+'.json'), row['proof_sha256']))
        blob = entry['used_image_sha256']
        copy_at(HERE/(code+'.jpg'), blob)
        require(blob not in hashes and entry['original_sha1'] not in hashes, 'Repeated image')
        hashes.update([blob,entry['original_sha1']])
        require(entry['license_fields']['Restrictions'] == '', 'Restricted photo')
        require(entry['permanent_link'] == 'https://commons.wikimedia.org/w/index.php?oldid='+str(int(entry['page_revision'])), 'Wrong source')
        if entry['license'] == 'CC0 1.0':
            require(entry['license_fields']['License'] == 'cc0' and entry['legal_code']['sha256'] == catalog['cc0_sha256'] and 'CC0 1.0 Universal' in entry['statement'], 'Missing CC0 evidence')
        else:
            require(entry['license'] == 'Public domain' and entry['license_fields']['License'] == 'pd' and 'This applies worldwide.' in entry['statement'], 'Missing worldwide declaration')
        photos[code]=entry
    require(len(photos) >= WINDOW, 'At least seven images are required')
    return photos

def check_commons(pool):
    # Compare page version, original file hash and declared status in one API request.
    params=dict(action='query',format='json',formatversion='2',prop='info|imageinfo',
        pageids='|'.join(str(p['page_id']) for p in pool.values()),
        iiprop='sha1|extmetadata',iiextmetadatalanguage='en',
        iiextmetadatafilter='License|Restrictions|LicenseShortName|LicenseUrl|Copyrighted')
    req=urllib.request.Request(API+'?'+urllib.parse.urlencode(params),headers={
        'User-Agent':'ChangyuanScenery/1.0 (https://changyuan.blog/; https://github.com/Achangzhuohua/changyuan.blog)'})
    with urllib.request.urlopen(req,timeout=25) as response:
        if urllib.parse.urlsplit(response.geturl()).hostname!='commons.wikimedia.org':
            raise RuntimeError('Unexpected endpoint')
        result=json.loads(response.read(1500000))
    if 'error' in result or 'continue' in result or not result.get('query',{}).get('pages'):
        raise RuntimeError('Incomplete API response')
    pages={p['pageid']:p for p in result['query']['pages'] if 'pageid' in p}
    excluded=[]
    for key,p in pool.items():
        current=pages.get(p['page_id'],{})
        info=(current.get('imageinfo') or [{}])[0]
        fields=info.get('extmetadata',{})
        if current.get('title')!=p['title'] or current.get('lastrevid')!=p['page_revision'] or info.get('sha1')!=p['original_sha1'] or any(
                fields.get(k,{}).get('value','')!=p['license_fields'][k]
                for k in ('License','LicenseShortName','LicenseUrl','Restrictions','Copyrighted')):
            excluded.append(key)
    return excluded

def rotate(pool, day, prior, excluded, verification):
    usable=[key for key in pool if key not in excluded]
    length=min(WINDOW, len(usable))
    existing = {item['date']:item['id'] for item in prior.get('photos',[])}
    reserved={key for dt,key in existing.items() if key in usable and (day-timedelta(days=length-1)).isoformat()<=dt<=day.isoformat()}
    chosen=set()
    result=[]
    order=list(pool)
    for age in range(length):
        when=day-timedelta(days=age)
        value=when.isoformat()
        key=existing.get(value)
        if key not in usable or key in chosen:
            start=(when-date(2026,12,29)).days%len(order)
            key=next(k for k in order[start:]+order[:start] if k in usable and k not in chosen and k not in reserved)
        chosen.add(key)
        p=pool[key]
        result.append(dict(id=key,date=value,name=p['name'],author=p['author'],license=p['license'],
            src='/scenery/'+key+'.jpg',source=p['permanent_link'],proof='/scenery/credits/?photo='+key))
    return dict(photos=result,checked=verification,skipped=sorted(excluded))

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--dry-run',action='store_true')
    args=parser.parse_args()
    today=datetime.now(CST).date()
    pool=load_pool()
    path=ROOT/'_data'/'scenery.json'
    require(not path.is_symlink() and not path.parent.is_symlink(),'Unsafe output')
    prior=json.loads(path.read_bytes()) if path.exists() else {}
    if prior.get('photos'):
        require(date.fromisoformat(prior['photos'][0]['date'])<=today,'Local date older than current issue')
    try:
        excluded=check_commons(pool)
        method='wikimedia-api'
    except (OSError,RuntimeError,ValueError,KeyError) as exc:
        # Only the original reviewed bytes are available offline. Never undo an earlier exclusion.
        print('::warning::Commons unavailable; using pinned local records ('+type(exc).__name__+')')
        excluded=prior.get('skipped',[])
        method='verified-local-snapshots'
    if excluded:
        print('::warning::Source metadata changed; suspended: '+', '.join(excluded))
    output=rotate(pool,today,prior,excluded,method)
    if output['photos']:
        output['fallback']=next((p for p in output['photos'][1:] if p['id']=='p01'),output['photos'][-1])
    print('Beijing',today,'verification',method,'roll',[(x['date'],x['id']) for x in output['photos']])
    if not args.dry_run:
        payload=dump(output)
        if not path.exists() or path.read_bytes()!=payload:
            path.write_bytes(payload)
if __name__=='__main__': main()
