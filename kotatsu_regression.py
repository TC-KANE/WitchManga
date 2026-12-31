"""Synthetic native-engine UI fixture. No live provider content is fetched."""
import functools,http.server,os,threading,urllib.parse,json
from io import BytesIO
from playwright.sync_api import sync_playwright,expect
from PIL import Image
server=http.server.ThreadingHTTPServer(('127.0.0.1',8878),functools.partial(http.server.SimpleHTTPRequestHandler,directory='dist'))
threading.Thread(target=server.serve_forever,daemon=True).start()
raw=BytesIO();Image.new('RGB',(640,960),'#612833').save(raw,format='PNG')
requests=[]
def respond(route,**kwargs):
    try:return route.fulfill(**kwargs)
    except Exception as e:
        if 'Route.fulfill' not in str(e):raise
book={'source':'Kotatsu','url':'https://vermanhwa.com/manga/atlas-original','ref':json.dumps({'source':'VERMANHWA','id':'122','url':'/manga/atlas-original'}),'kind':'Manhwa','title':'Atlas Original','edition':'es','adult':True,'poster':'web:https://vermanhwa.com/cover.png'}
chap=[{'id':'84','kotatsuUrl':'/manga/atlas-original/chapter-2','label':'Capítulo 2','lang':'es','number':2,'credit':'VerManhwa'},{'id':'83','kotatsuUrl':'/manga/atlas-original/chapter-1','label':'Capítulo 1','lang':'es','number':1,'credit':'VerManhwa'}]
def native(r):
    payload=json.loads(urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query)['payload'][0]);requests.append(payload)
    op=payload['op']
    if op=='registry': data=[{'id':'VERMANHWA','title':'VerManhwa','domain':'vermanhwa.com','lang':'es','kind':'Manhwa','adult':True}]
    elif op=='search': data=[book]
    elif op=='details': data={'book':book,'chapters':chap}
    elif op=='pages':
        assert (payload['id'],payload['chapter']) in {(c['id'],c['kotatsuUrl']) for c in chap}
        data=['web:https://vermanhwa.com/p1.png','web:https://vermanhwa.com/p2.png']
    else: raise AssertionError(payload)
    return respond(r,json={'ok':True,'data':data})
def web(r):
    u=urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query).get('url',[''])[0]
    if u.endswith('.png'):return respond(r,body=raw.getvalue(),content_type='image/png')
    return respond(r,status=503)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-gpu'])
    page=b.new_page(viewport={'width':360,'height':800})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("""window.readerScanKey='fixture';localStorage.setItem('wr-options',JSON.stringify({lang:'es',adult:true,updates:false,saver:false}))""")
    page.route('**/kotatsu?*',native);page.route('**/web?*',web);page.route('**/remote?*',web)
    page.goto('http://127.0.0.1:8878/WitchManga.html')
    page.locator('[data-tab=all]').click();page.locator('#query').fill('Atlas Original')
    expect(page.get_by_role('button',name='Buscar también con Kotatsu')).to_be_visible(timeout=20000)
    assert not requests,requests
    page.get_by_role('button',name='Buscar también con Kotatsu').click()
    expect(page.locator('.netHit[data-host="vermanhwa.com"]')).to_have_count(1,timeout=18000)
    page.locator('.netHit[data-host="vermanhwa.com"]').click()
    expect(page.locator('.episode')).to_have_count(2)
    page.get_by_role('button',name='Leer · Capítulo 1',exact=True).click()
    expect(page.locator('#viewport img[data-page="1"]')).to_have_js_property('naturalWidth',640)
    assert any(r.get('chapter')=='/manga/atlas-original/chapter-1' for r in requests)
    assert all(op in [r['op'] for r in requests] for op in ['registry','search','details','pages'])
    assert not errors,errors
    print('PASS · Kotlin adapter contract, source search, chapter locators and ordered reading')
    page.wait_for_timeout(500)
    page.unroute_all(behavior='wait')
    b.close()
