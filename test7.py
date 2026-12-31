import http.server, threading, functools, os, json, tempfile, zipfile, urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from PIL import Image
from io import BytesIO
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8873),functools.partial(http.server.SimpleHTTPRequestHandler,directory='dist'))
threading.Thread(target=srv.serve_forever,daemon=True).start()
tmp=tempfile.TemporaryDirectory()
def picture(color):
 b=BytesIO();Image.new('RGB',(650,900),color).save(b,format='PNG');return b.getvalue()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-gpu'])
 t=browser.new_page(has_touch=True,viewport={'width':390,'height':800})
 errors=[];requests=[];broken=True
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.on('console',lambda x:print(x.text[:120]) if x.type=='error' else None)
 t.set_default_timeout(3700)
 def fulfill(r):
  url=urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query)['url'][0]
  requests.append(url)
  if url=="https://vermanhwa.com/":return r.fulfill(body='<a href="/manhwa/estrella"><h3>Estrella</h3><span class="genre">Acción</span></a>')
  if url=="https://vermanhwa.com/manhwa/estrella":return r.fulfill(body='<h1>Estrella</h1><a href="/manhwa/otra/leer/0">0</a><a href="/manhwa/estrella/leer/9">9</a><a href="/manhwa/estrella/leer/1">1</a>')
  if url.endswith("/leer/1"):return r.fulfill(body='<div class="reader"><img src="/1.webp"><img src="/2.webp"></div>')
  if url=="https://primary.test/chapter-1":return r.fulfill(status=404)
  if 'bing.com/search?' in url and 'Orion' in url:
   return r.fulfill(body='<rss><channel>'+''.join('<item><title>Orion</title><link>https://'+host+'.test/manga/orion</link></item>' for host in ['castellano','english','unknown'])+'</channel></rss>')
  if url.endswith('/manga/orion'):
   hint=' lang="es-AR"' if 'castellano.' in url else ' lang="en-US"' if 'english.' in url else ''
   return r.fulfill(body='<html'+hint+'><title>Orion</title><a href="/chapter-3">Chapter 3</a><a href="/chapter-4">Chapter 4</a></html>')
  if url.endswith('/chapter-3'):
   return r.fulfill(headers={'X-Reader-URL':'https://images.test/dir/3'},body='<div id="readerarea"><img data-src="data:image/png," data-lazy-src="first.webp"><picture><source srcset="second.webp 800w"><img src="placeholder.jpg"></picture><img src="/covers/4.jpeg"></div>')
  if url.endswith('/chapter-4'):
   return r.fulfill(body='<script type="application/json">{"chapter":{"pages":[{"url":"/failed.webp"}]}}</script>')
  if url.endswith('/failed.webp') and broken:return r.fulfill(status=404)
  if 'webtoons.com/' in url:return r.fulfill(body='<html></html>')
  if 'duckduckgo.com' in url:
   return r.fulfill(body='<a class="result__a" href="https://manga.test/manga/historia">Historia</a>')
  if 'bing.com/search?' in url:
   return r.fulfill(body='<rss><channel><item><title>Sample - Wikipedia</title><link>https://en.wikipedia.org/wiki/Sample</link></item><item><title>Sample online</title><link>https://store.example.com/product/sample</link></item><item><title>Serie distinta</title><link>https://comic.test/manga/otra</link></item>'+''.join('<item><title>Historia</title><link>https://'+host+'/serie</link></item>' for host in ['example.org','comic.test','other.test'])+'</channel></rss>')
  if url.endswith(('/serie','/manga/historia')):return r.fulfill(body='<html lang="en"><title>Historia</title><meta property="og:description" content="Sinopsis de '+urllib.parse.urlsplit(url).hostname+'"><meta property="og:image" content="/cover.webp"><a href="/chapter-1">Chapter 1</a><a href="/chapter-2">Chapter 2</a><a href="javascript:alert(1)">Chapter 3</a>')
  if url.endswith('/chapter-1'):return r.fulfill(body='<div class="reading-content"><img src="/3.webp"><img src="/4.webp"><img src="/5.webp"></div>')
  if url.endswith('/chapter-2'):return r.fulfill(body='<script>throw Error()</script><div class="reading-content"><img data-src="/1.webp"><img src="/2.webp"><img src="http://localhost/private"></div>')
  if r.request.resource_type=='image' or '/data/' in url or 'low-res/' in url or url.endswith('.webp'):
   return r.fulfill(content_type='image/png',body=picture('coral'))
  if 'sources.json' in url:return r.fulfill(json=json.loads(Path('sources.json').read_text()))
  if 'manga?' in url:
   return r.fulfill(json={'data':[{'id':rate,'attributes':{'title':{'en':'Sample '+rate},'originalLanguage':'ja','contentRating':rate,'tags':[]},'relationships':[]} for rate in ('safe','erotica')]})
  if '/feed?' in url:
   return r.fulfill(json={'total':2,'data':[{'id':str(i),'attributes':{'chapter':str(i),'translatedLanguage':'en'},'relationships':[{'type':'scanlation_group','attributes':{'name':'Test'}}]} for i in [2,1]]})
  if 'at-home' in url:return r.fulfill(json={'baseUrl':'https://uploads.mangadex.org','chapter':{'hash':'abc','data':['1.png','2.png']}})
  return r.fulfill(status=503)
 t.route('**/remote?*',fulfill)
 t.route('**/web?*',fulfill)
 t.goto('http://127.0.0.1:8873/WitchManga.html')
 t.wait_for_timeout(300)
 if errors:raise Exception(errors)
 t.screenshot(path=tmp.name+'/home.png')
 assert t.locator('#suggestions').is_visible()
 for w in [320,360,390,412,480,508,760,1200]:
  t.set_viewport_size(dict(width=w,height=800))
  cards=t.locator('.suggestGrid article .cover')
  if cards.count()>1:
   boxes=cards.evaluate_all('els=>els.slice(0,2).map(el=>el.getBoundingClientRect())')
   if boxes[0]['left']!=boxes[1]['left']:
    assert abs(boxes[0]['top']-boxes[1]['top'])<=1 and abs(boxes[0]['width']-boxes[1]['width'])<=1
  t.screenshot(path='grid'+str(w)+'.png')
  assert t.locator('#quick button').count()==3
  assert len(set(t.locator('#quick button').evaluate_all('bs=>bs.map(b=>b.offsetTop)')))==1
  assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert not t.locator('#discover').is_visible()
 for w in [320,360,390,412,480,508,760,1200]:
  t.set_viewport_size(dict(width=w,height=round(w*2.22) if w<600 else 800))
  for tab in ['all','current','wish','profile','home']:
   t.click('[data-tab="'+tab+'"]')
   if tab=='home':t.click('#findSeries')
   assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),(tab,w)
   if tab!='profile':
    assert t.locator('#query').is_visible()
    assert t.evaluate("new Set([...document.querySelectorAll('#discover>*')].map(n=>n.offsetHeight)).size===1")
    t.click('#filters')
    assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),(tab,w,'filters')
    assert t.locator('#searchFilters button').evaluate_all('buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth+1)'),(w,tab,'texto del botón')
    if w in (320,360,390,508,760) and tab=='home':t.screenshot(path='filters'+str(w)+'.png')
    t.click('#filters')
   if tab=='wish' and w in (320,508):t.screenshot(path='wish'+str(w)+'.png')
   if tab=='home':t.click('#findSeries')
 t.set_viewport_size(dict(width=360,height=800))
 t.click('#findSeries');t.click('#filters')
 expect(t.locator('#siteOptions')).to_contain_text('VerManhwa')
 expect(t.locator('#siteOptions')).to_contain_text('ManhwaWeb')
 expect(t.locator('#siteOptions')).not_to_contain_text('Lector XD')
 t.screenshot(path='search.png')
 t.click('#findSeries')
 t.click('#appearance')
 t.select_option('[aria-label="Vista del inicio"]','list')
 t.select_option('[aria-label="Género de Inicio"]','Action')
 t.screenshot(path='settings.png')
 t.click('#close')
 t.click('#reloadFeed')
 expect(t.locator('#reloadFeed')).to_be_enabled()
 print(t.locator('#suggestions').inner_text(),errors)
 t.screenshot(path='home.png')
 t.click('#surprise')
 expect(t.locator('#reader')).to_be_visible(timeout=15000)
 print(requests[-6:],errors,t.locator('#details').inner_text()[:100])
 assert any(u.endswith('/estrella/leer/1') for u in requests)
 assert t.locator('#reader').is_visible()
 assert not errors
