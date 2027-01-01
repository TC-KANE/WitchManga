"""Real, openly licensed Pepper & Carrot smoke. No other sites or credentials."""
import functools,http.server,os,threading,urllib.request,urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

server=http.server.ThreadingHTTPServer(('127.0.0.1',8890),functools.partial(http.server.SimpleHTTPRequestHandler,directory='dist'))
threading.Thread(target=server.serve_forever,daemon=True).start()
class SameHost(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        p=urllib.parse.urlsplit(newurl)
        if p.scheme!='https' or p.hostname!='www.peppercarrot.com' or p.port:
            raise ValueError('Unexpected redirect')
        return super().redirect_request(req,fp,code,msg,headers,newurl)
opener=urllib.request.build_opener(SameHost())
def route(r):
    u=urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query).get('url',[''])[0]
    target=urllib.parse.urlsplit(u)
    if target.hostname=='raw.githubusercontent.com' and target.path.endswith('/sources.json'):
        return r.fulfill(body=Path('sources.json').read_text())
    if target.scheme!='https' or target.hostname!='www.peppercarrot.com' or target.port:
        return r.fulfill(status=503)
    try:
        req=urllib.request.Request(u,headers={'User-Agent':'WitchManga/2.2.10 (contacto@covenantdevs.com)'})
        with opener.open(req,timeout=15) as response:
            limit=32*1024*1024
            body=response.read(limit+1)
            if len(body)>limit:raise ValueError('Oversized response')
            return r.fulfill(body=body,status=200,content_type=response.headers.get_content_type(),headers={'X-Reader-URL':response.geturl()})
    except urllib.error.HTTPError as e:
        return r.fulfill(status=e.code)
    except Exception:
        return r.fulfill(status=502)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-gpu'])
    page=browser.new_page(viewport={'width':360,'height':800})
    page.route('**/web?*',route);page.route('**/remote?*',route)
    page.add_init_script("localStorage.setItem('wr-options',JSON.stringify({lang:'es',updates:false,saver:true,fallback:false}))")
    page.goto('http://127.0.0.1:8890/WitchManga.html')
    page.locator('[data-tab=all]').click()
    page.locator('#query').fill('https://www.peppercarrot.com')
    page.locator('.netHit').first.click()
    expect(page.locator('.episode').first).to_be_visible(timeout=35000)
    page.get_by_role('button',name='Leer ·',exact=False).first.click()
    expect(page.locator('#viewport img[data-page="1"]')).not_to_have_class('panelImage failed',timeout=35000)
    page.wait_for_function("document.querySelector('#viewport img[data-page=\"1\"]')?.naturalWidth > 0",timeout=35000)
    assert page.locator('#viewport img[data-page="1"]').get_attribute('src').startswith(('/remote?url=','/web?url='))
    print('PASS · live public metadata, chapter and direct CC BY 4.0 raster image in embedded browser')
    browser.close()
