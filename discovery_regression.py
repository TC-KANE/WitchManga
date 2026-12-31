"""Discovery pipeline: direct provider search, paging, no legacy requests, and reading.

All fixtures are invented and public page shapes; no third-party artwork is fetched.
"""
import functools, http.server, os, threading, urllib.parse, json
from io import BytesIO
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from PIL import Image

server=http.server.ThreadingHTTPServer(('127.0.0.1',8877),functools.partial(http.server.SimpleHTTPRequestHandler,directory='dist'))
threading.Thread(target=server.serve_forever,daemon=True).start()
raw=BytesIO(); Image.new('RGB',(500,750),'#8f3856').save(raw,format='PNG')
requests=[]
home_failed=False
def route(r):
    u=urllib.parse.parse_qs(urllib.parse.urlsplit(r.request.url).query).get('url',[''])[0]; requests.append(u)
    p=urllib.parse.urlsplit(u); host=p.hostname; query=urllib.parse.parse_qs(p.query)
    if host=='api.manhwaweb.com' and p.path=='/manhwa/library':
        n=int(query.get('page',['0'])[0])
        if not query.get('buscar'):
            return r.fulfill(json={'data':[{'real_id':'blocked-home-'+str(i),'the_real_name':'Blocked Home '+str(i),'_imagen':'https://www.manhwaweb.com/denied-home-'+str(i)+'.png'} for i in range(8)],'next':False})
        return r.fulfill(json={'data':[{'real_id':'atlas-'+str(i),'the_real_name':'Atlas '+str(i),'_imagen':'https://www.manhwaweb.com/cover-'+str(i)+'.png'} for i in range(n*6+1,n*6+7)],'next':n==0})
    if host=='api.manhwaweb.com' and p.path.startswith('/manhwa/see/'):
        slug=p.path.rsplit('/',1)[-1]
        return r.fulfill(json={'real_id':slug,'name_esp':'Atlas '+slug.rsplit('-',1)[-1], 'chapters':[{'chapter':1,'versions':[{'link':'/leer/'+slug+'/v1','create':1}]},{'chapter':2,'versions':[{'link':'/leer/'+slug+'/v2','create':2}]}]})
    if host=='api.manhwaweb.com' and p.path.startswith('/chapters/see_new/'):
        return r.fulfill(json={'img':['https://www.manhwaweb.com/p1.png','https://www.manhwaweb.com/p2.png']})
    if host=='www.manhwaweb.com' and p.path=='/library':
        n=1 if query.get('page',['1'])[0]=='1' else 2
        body=''.join(f'<article><a href="/manhwa/atlas-{i}"><h3>Atlas {i}</h3><img src="/cover-{i}.png"></a></article>' for i in range((n-1)*6+1,n*6+1))
        if n==1:body+='<nav class="pagination"><a rel="next" href="/library?buscar=Atlas&amp;page=2">Siguiente</a></nav>'
        return r.fulfill(body='<html lang="es">'+body+'</html>')
    if host=='vermanhwa.com' and p.path=='/':
        return r.fulfill(body='<html lang="es"><form method="get" action="/buscar"><input name="q" type="search"></form></html>')
    if host=='vermanhwa.com' and p.path=='/buscar':
        assert query.get('q')==['Atlas'],query
        return r.fulfill(body='<a href="/manhwa/atlas-1"><h2>Atlas 1</h2></a><a href="/manhwa/atlas-ver"><h2>Atlas Ver</h2></a>')
    if host=='manwhas.net' and p.path=='/':
        if home_failed:return r.fulfill(status=503)
        return r.fulfill(body='<form method="get" action="/buscar"><input name="q" type="search"></form>'
            '<article><a href="/manhwa/home-art"><picture><source data-srcset="/home-small.png 300w, /home-large.png 800w"><img src="/placeholder.png"></picture></a><a href="/manhwa/home-art"><h2>Home Art</h2></a></article>'
            '<article><a href="/manhwa/home-metadata"><h2>Home Metadata</h2></a></article>'
            '<article><a href="/manhwa/home-blocked"><h2>Home Blocked</h2><img src="/blocked.png"></a></article>'
            '<article><a href="/manhwa/home-stale"><h2>Home Stale</h2><img src="/old-cover.png"></a></article>')
    if host=='manwhas.net' and p.path=='/buscar':
        assert query.get('q')==['Atlas'],query
        return r.fulfill(body='<a href="/manhwa/atlas-net"><h2>Atlas Net</h2><img src="/cover.png"></a>')
    if host=='manwhas.net' and p.path=='/manhwa/home-metadata':
        return r.fulfill(body='<html lang="es"><head><meta property="og:image" content="/home-detail.png"><title>Home Metadata</title></head><a href="/chapter-1">Capítulo 1</a></html>')
    if host=='manwhas.net' and p.path=='/manhwa/home-stale':
        return r.fulfill(body='<html lang="es"><head><meta property="og:image" content="/new-cover.png"><title>Home Stale</title></head><a href="/chapter-1">Capítulo 1</a></html>')
    if host=='manwhas.net' and p.path=='/old-cover.png':return r.fulfill(status=404)
    if host=='manwhas.net' and p.path=='/blocked.png' or p.path.startswith('/denied-home-'):return r.fulfill(status=403)
    if host in ('vermanhwa.com','www.manhwaweb.com','manwhas.net') and p.path.startswith('/manhwa/'):
        title='Atlas '+p.path.rsplit('-',1)[-1].capitalize()
        return r.fulfill(body=f'<html lang="en"><title>{title}</title><a href="/chapter-1">Capítulo 1</a><a href="/chapter-2">Capítulo 2</a></html>')
    if host in ('vermanhwa.com','www.manhwaweb.com','manwhas.net') and p.path.startswith('/chapter-'):
        return r.fulfill(body='<html lang="es"><div class="reading-content"><img src="/p1.png"><img src="/p2.png"></div></html>')
    if p.path.endswith('.png'):return r.fulfill(body=raw.getvalue(),content_type='image/png')
    if host=='www.bing.com':
        return r.fulfill(body='<rss><channel><item><title>Atlas retirado</title><link>https://mangadex.org/title/atlas</link></item><item><title>Atlas externo</title><link>https://unconfirmed.test/manga/atlas</link></item></channel></rss>')
    if host=='html.duckduckgo.com':return r.fulfill(body='<html><div class="no-results"></div></html>')
    if host=='unconfirmed.test':return r.fulfill(status=403)
    if u.endswith('/sources.json'):return r.fulfill(json=json.loads(Path('sources.json').read_text()))
    return r.fulfill(status=503)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-gpu'])
    page=b.new_page(viewport={'width':360,'height':800})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("""localStorage.setItem('wr-options',JSON.stringify({lang:'es',updates:false,saver:false,manhwaReader:'internal'}))""")
    page.route('**/web?*',route);page.route('**/remote?*',route)
    page.goto('http://127.0.0.1:8877/WitchManga.html')
    cards=page.locator('#suggestions article')
    for title in ('Home Art','Home Metadata','Home Stale'):
        card=cards.filter(has_text=title)
        card.scroll_into_view_if_needed()
        expect(card.locator('.cover img')).to_have_js_property('naturalWidth',500,timeout=25000)
        assert '/web?url=' in card.locator('.cover img').get_attribute('src')
    denied=cards.filter(has_text='Home Blocked')
    if denied.locator('.cover').get_attribute('data-cover-state') not in ('unavailable','missing'):
        denied.scroll_into_view_if_needed()
    expect(denied.locator('.cover')).to_have_attribute('data-cover-state','unavailable',timeout=15000)
    summary=page.locator('.unavailableSuggestions summary')
    expect(summary).to_contain_text('Sin portada disponible')
    assert not page.locator('.unavailableSuggestions').evaluate('(d)=>d.open')
    summary.click()
    expect(denied).to_be_visible()
    compact=page.locator('.suggestFallback')
    assert compact.bounding_box()['width'] - denied.bounding_box()['width'] < 2
    assert denied.bounding_box()['height'] < 100
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    summary.click()
    expect(page.locator('.suggestFallback article').filter(has_text='Home Blocked')).to_have_count(1)
    expect(page.locator('.suggestGrid article').filter(has_text='Home Stale').locator('img')).to_have_js_property('naturalWidth',500)
    assert 'https://manwhas.net/new-cover.png' in requests
    assert requests.count('https://manwhas.net/blocked.png')==1
    assert 'https://manwhas.net/home-large.png' in requests
    assert 'https://manwhas.net/placeholder.png' not in requests
    assert 'https://manwhas.net/home-detail.png' in requests
    home_failed=True
    page.locator('#reloadFeed').scroll_into_view_if_needed()
    expect(page.locator('#reloadFeed')).to_be_enabled(timeout=20000)
    page.locator('#reloadFeed').click()
    expect(page.locator('#reloadFeed')).to_be_enabled(timeout=20000)
    expect(page.locator('#suggestions')).to_contain_text('fichas anteriores')
    expect(cards.filter(has_text='Home Art').locator('img')).to_have_js_property('naturalWidth',500)
    assert requests.count('https://manwhas.net/blocked.png')==1
    home_failed=False
    page.evaluate('window.scrollTo(0,0)')
    page.screenshot(path='wm-home-360.png')
    page.locator('[data-tab=all]').click()
    page.locator('#filters').click()
    picker=page.locator('#siteOptions')
    expect(picker).to_contain_text('VerManhwa');expect(picker).to_contain_text('ManhwaWeb');expect(picker).not_to_contain_text('MangaDex')
    expect(picker).to_contain_text('Manwhas.net')
    assert picker.locator('button').first.inner_text() in ('VerManhwa','ManhwaWeb','Manwhas.net')
    assert not page.locator('#moreSources').evaluate('(d)=>d.open')
    assert not page.locator('#filterTools').evaluate('(d)=>d.open')
    assert page.locator('#searchFilters').bounding_box()['height'] < 420
    page.screenshot(path='wm-filter-360.png')
    page.locator('#moreSources summary').focus()
    page.keyboard.press('Enter')
    assert page.locator('#moreSources').evaluate('(d)=>d.open')
    page.keyboard.press('Enter')
    assert not page.locator('#moreSources').evaluate('(d)=>d.open')
    page.set_viewport_size({'width':1440,'height':900})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path='wm-filter-1440.png')
    page.set_viewport_size({'width':360,'height':800})

    page.locator('#filters').click()
    page.locator('#query').fill('Atlas')
    expect(page.locator('.netHit[data-host="www.manhwaweb.com"]')).to_have_count(12,timeout=22000)
    assert len(page.locator('.netHit[data-host="www.manhwaweb.com"]').all())==12
    expect(page.locator('.netHit[data-host="vermanhwa.com"]')).to_have_count(2,timeout=22000)
    expect(page.locator('.netHit[data-host="manwhas.net"]')).to_have_count(1,timeout=22000)
    net_cover=page.locator('.netHit[data-host="manwhas.net"] .cover')
    net_cover.scroll_into_view_if_needed()
    expect(net_cover.locator('img')).to_have_js_property('naturalWidth',500,timeout=15000)
    assert any('api.manhwaweb.com/manhwa/library?buscar=Atlas&page=1' in x for x in requests)
    assert 'https://vermanhwa.com/buscar?q=Atlas' in requests
    assert not any('mangadex.org' in x or 'manwhaweb.com' in x or 'vermanwha.com' in x for x in requests)
    assert page.locator('.netHit').first.get_attribute('data-host') in ('vermanhwa.com','www.manhwaweb.com','manwhas.net')
    assert not any('/chapters/see_new/' in x for x in requests),requests
    # The title opens directly; no need to select a source or manually scroll through chapters.
    page.locator('.resultGroup > .netHit').first.click()
    expect(page.locator('.episode')).to_have_count(2)
    page.get_by_role('button',name='Leer · Capítulo 1',exact=True).click()
    expect(page.locator('#viewport img[data-page="1"]')).to_have_js_property('naturalWidth',500)
    assert '/web?url=' in page.locator('#viewport img[data-page="1"]').get_attribute('src')
    assert not errors,errors
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print('PASS · sources first, catalog search and declared public form, paging, no 5-title cap, failed language check preserved, no retired source requests, one-click reading')
    b.close()
