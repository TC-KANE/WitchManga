"""Migration regression: an old saved Kotatsu book reads via WitchEngine only."""
import functools,http.server,os,threading,urllib.parse,json
from io import BytesIO
from playwright.sync_api import sync_playwright,expect
from PIL import Image
server=http.server.ThreadingHTTPServer(('127.0.0.1',8878),functools.partial(http.server.SimpleHTTPRequestHandler,directory='dist'))
threading.Thread(target=server.serve_forever,daemon=True).start()
raw=BytesIO();Image.new('RGB',(640,960),'#612833').save(raw,format='PNG')
calls=[];native=[]
base='https://vermanhwa.com/manga/atlas-original'
chapter={'id':'83','kotatsuUrl':'/manga/atlas-original/chapter-1','label':'Capítulo 1','lang':'es','number':1,'credit':'VerManhwa'}
book={'id':'legacy-fixture','source':'Kotatsu','url':base,'ref':json.dumps({'source':'VERMANHWA','id':'122','url':'/manga/atlas-original'}),'kind':'Manhwa','title':'Atlas Original','edition':'es','state':'current','type':'Serie','notes':[],'chapter':chapter,'history':{'83':{'chapter':chapter,'done':False,'time':1}},'positions':{'83':{'page':2,'offset':0}},'page':2,'count':2,'started':True,'zoom':1,'offset':0}
def web(r):
    u=urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query).get('url',[''])[0];calls.append(u)
    if u==base:
        return r.fulfill(body='<html lang="es"><title>Atlas Original</title><a href="/manga/atlas-original/chapter-2">Capítulo 2</a><a href="/manga/atlas-original/chapter-1">Capítulo 1</a></html>')
    if u==base+'/chapter-1':
        return r.fulfill(body='<html lang="es"><title>Atlas Original Capítulo 1</title><main><article><img data-src="https://cdn.example.org/af19.webp"><img data-src="https://cdn.example.org/bf45.webp"></article></main></html>')
    if u.startswith('https://cdn.example.org/'):
        return r.fulfill(body=raw.getvalue(),content_type='image/png')
    return r.fulfill(status=503)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-gpu'])
    page=b.new_page(viewport={'width':360,'height':800})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("window.readerScanKey='fixture';localStorage.setItem('wr-options',JSON.stringify({lang:'es',adult:true,updates:false,fallback:false}));localStorage.setItem('witchmanga:legacy-fixture',"+json.dumps(json.dumps(book))+")")
    page.route('**/kotatsu?*',lambda r:(native.append(r.request.url),r.fulfill(status=503)))
    page.route('**/web?*',web);page.route('**/remote?*',web)
    page.goto('http://127.0.0.1:8878/WitchManga.html')
    page.locator('[data-tab=all]').click()
    page.get_by_text('Atlas Original',exact=True).first.click()
    expect(page.locator('.episode')).to_have_count(2,timeout=15000)
    page.get_by_role('button',name='Continuar',exact=True).click()
    expect(page.locator('#viewport img[data-page="2"]')).to_have_js_property('naturalWidth',640,timeout=15000)
    page.wait_for_timeout(450)
    saved=page.evaluate("JSON.parse(localStorage.getItem('witchmanga:legacy-fixture'))")
    assert saved['chapter']['id']=='83' and saved['id']=='legacy-fixture' and saved['page']==2,saved
    assert base+'/chapter-1' in calls and not native,(calls,native)
    assert not errors,errors
    print('PASS · old book and chapter identifiers, public-link migration, opaque CDN images, saved page 2; no native engine')
    page.wait_for_timeout(250)
    page.unroute_all(behavior='wait')
    b.close()
