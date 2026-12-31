"""One normal public API metadata smoke; no page image or account access."""
import json,re,urllib.request,urllib.parse,urllib.error
BASE='https://api.manhwaweb.com'
class SameHost(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if urllib.parse.urlsplit(newurl).scheme!='https' or urllib.parse.urlsplit(newurl).hostname!='api.manhwaweb.com':
            raise ValueError('external_redirect')
        return super().redirect_request(req,fp,code,msg,headers,newurl)
opener=urllib.request.build_opener(SameHost())
def get(path):
    req=urllib.request.Request(BASE+path,headers={'Accept':'application/json','User-Agent':'WitchManga/2.1.0 (contacto@covenantdevs.com)'})
    with opener.open(req,timeout=12) as response:
        data=response.read(4*1024*1024+1)
        if len(data)>4*1024*1024:raise ValueError('metadata_size_limit')
        return json.loads(data)
def safe_token(v):
    return isinstance(v,str) and bool(re.fullmatch(r'[\w.-]{1,180}',v)) and v not in ('.','..')
stage='search'
try:
    data=get('/manhwa/library?'+urllib.parse.urlencode({'buscar':'ZomGan','erotico':'no','page':0}))
    matches=[r for r in data.get('data',[]) if safe_token(r.get('real_id'))]
    if not matches:raise ValueError('empty_search')
    stage='chapters'
    detail=get('/manhwa/see/'+urllib.parse.quote(matches[0]['real_id'],safe=''))
    versions=[]
    for c in detail.get('chapters',[]):
        if c.get('locked') or c.get('paid') or c.get('isLocked'):continue
        variants=[dict(v,protocol='current') for v in c.get('versions') or []]
        if c.get('link') and c.get('create'):
            variants.append(dict(link=c['link'],create=c['create'],protocol='legacy'))
        elif variants and variants[0].get('link') and c.get('create') and not variants[0].get('create'):
            variants[0].update(create=c['create'],protocol='legacy')
        versions.extend(v for v in variants if v.get('create') and isinstance(v.get('link'),str) and not v.get('locked') and not v.get('paid'))
    if not versions:raise ValueError('empty_chapters')
    stage='pages'
    url=urllib.parse.urljoin('https://www.manhwaweb.com/',versions[-1]['link'])
    if urllib.parse.urlsplit(url).hostname not in ('www.manhwaweb.com','manhwaweb.com'):raise ValueError('unexpected_chapter_host')
    slug=urllib.parse.urlsplit(url).path.rstrip('/').rsplit('/',1)[-1]
    if not safe_token(slug):raise ValueError('invalid_chapter_link')
    path='/chapters/see/' if versions[-1]['protocol']=='legacy' else '/chapters/see_new/'
    encoded=urllib.parse.quote(slug,safe='')
    try:
        payload=get(path+encoded)
    except urllib.error.HTTPError as e:
        if e.code!=404:raise
        print(json.dumps({'source':'ManhwaWeb','stage':'pages','status':'route_not_found','route':path}))
        payload=get(('/chapters/see_new/' if path=='/chapters/see/' else '/chapters/see/')+encoded)
    pages=payload.get('img') or (payload.get('chapter') or {}).get('img',[])
    if not isinstance(pages,list) or not pages or any(not isinstance(p,str) or urllib.parse.urlsplit(p).scheme!='https' for p in pages):raise ValueError('empty_or_invalid_page_list')
    print(json.dumps({'source':'ManhwaWeb','status':'metadata_chain_ok','search_results':len(matches),'released_versions':len(versions),'page_urls':len(pages)}))
except urllib.error.HTTPError as e:
    print(json.dumps({'source':'ManhwaWeb','status':'http_error','stage':stage,'http':e.code}))
    raise SystemExit(1)
except Exception as e:
    print(json.dumps({'source':'ManhwaWeb','status':'unverified','stage':stage,'error':type(e).__name__}))
    raise SystemExit(1)
