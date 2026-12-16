import http.server, threading, functools, os, json, tempfile, zipfile, urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from PIL import Image
from io import BytesIO
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8862),functools.partial(http.server.SimpleHTTPRequestHandler,directory='dist'))
threading.Thread(target=srv.serve_forever,daemon=True).start()
tmp=tempfile.TemporaryDirectory()
def picture(color):
 b=BytesIO();Image.new('RGB',(650,900),color).save(b,format='PNG');return b.getvalue()
cbz=tmp.name+'/Manhwa ejemplo.cbz'
with zipfile.ZipFile(cbz,'w') as z:
 for i in [10,2,1]:z.writestr(str(i)+'.png',picture(('pink' if i==1 else 'teal' if i==2 else 'navy')))
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-gpu'])
 t=browser.new_page(has_touch=True,viewport={'width':390,'height':800})
 errors=[];requests=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.on('console',lambda x:print(x.text[:120]) if x.type=='error' else None)
 t.set_default_timeout(3700)
 def fulfill(r):
  url=urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query)['url'][0]
  requests.append(url)
  if url.endswith('/serie'):return r.fulfill(body='<html lang="en"><title>Historia</title><a href="/chapter-1">Chapter 1</a><a href="/chapter-2">Chapter 2</a><a href="javascript:alert(1)">Chapter 3</a>')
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
 t.goto('http://127.0.0.1:8862/WitchManga.html')
 t.wait_for_timeout(300)
 if errors:raise Exception(errors)
 t.screenshot(path=tmp.name+'/home.png')
 def click(s):t.click(s)
 def exact(s):t.get_by_text(s,exact=True).click()
 def select(s,v):t.locator(s).select_option(v)
 def check(s):expect(t.locator(s).first).to_be_visible()
 click('#importTop');t.set_input_files('#files',cbz);click('#scanAll');click('#scanImport')
 check('.card');click('.card');check('.strip img')
 t.wait_for_timeout(350)
 click('#next');expect(t.locator('#pos')).to_have_value('2')
 click('#bookmark');click('#back');t.reload();click('.card');expect(t.locator('#pos')).to_have_value('2')
 click('#theme');exact('Manga ←');check('#viewport .panelImage');t.keyboard.press('ArrowLeft')
 expect(t.locator('#pos')).to_have_value('3');click('#back');click('.manage')
 select('#details select:first-of-type','drop');click('#close');click('[data-tab=drop]');check('.card')
 click('[data-tab=all]');click('#explore')
 select('#details select[aria-label^="Idioma"]','en')
 check('.catalogRow b')
 expect(t.locator('.catalogRow b')).to_have_count(2)
 assert t.get_by_text('Sample erotica').count()==0
 assert 'availableTranslatedLanguage%5B%5D=en' in next(u for u in requests if 'manga?' in u)
 click('.catalogRow b:has-text("Sample safe")');check('.episode');t.locator('.download').first.click();check('button.download:has-text("✓")')
 t.locator('.episode button').first.click();check('#viewport .panelImage');click('#back')
 click('#appearance');exact('Contenido +18 · Desactivado');exact('Tengo 18 años o más · Activar');click('#close')
 click('#explore');click('.finder button');check('b:has-text("Sample erotica")')
 click('#close');click('#appearance');exact('Ocultar contenido +18');click('#close')
 t.reload();t.locator('.card').filter(has_text='Sample safe').click();check('#viewport .panelImage')
 assert t.locator('#viewport .panelImage').get_attribute('src').startswith('blob:')
 assert not errors,errors
 print('PASS · biblioteca, CBZ, vertical, RTL, filtros, idioma, +18, descargas y reanudación')

 click('#back');click('#explore');exact('Añadir sitio')
 t.fill('#details input[type=url]','https://example.org/find?q={q}');exact('Guardar sitio');check('button:has-text("example.org")')
 t.reload();click('#explore');check('button:has-text("example.org")')
 t.fill('.finder input','https://example.org/serie');click('.finder button')
 expect(t.locator('.episode')).to_have_count(2)
 expect(t.locator('.episode b').first).to_have_text('Chapter 2')
 t.locator('.episode button').first.click();check('#viewport .panelImage')
 expect(t.locator('#pos')).to_have_attribute('max','2')
 assert not errors,errors
 print('PASS · sitio personalizado, capítulos, páginas y persistencia')
