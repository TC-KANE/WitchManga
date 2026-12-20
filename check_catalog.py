import concurrent.futures,subprocess,json,re,urllib.parse as u
hosts=re.findall(r"\['[^']+','([^']+)'",open('catalog.js').read())
def probe(host):
 url='https://'+host+({'lectorxd.com':'/catalogo','www.webtoons.com':'/es/genres/romance','mangatoon.mobi':'/es/','www.moarmanga.com':'/es/','www.peppercarrot.com':'/es/webcomics/peppercarrot.html','api.mangadex.org':'/manga?limit=1'}.get(host,'/'))
 p=subprocess.run(['curl','--proto','=https','--proto-redir','=https','--max-redirs','3','--max-time','18','-sSL','-w','\\n%{http_code} %{url_effective}',url],capture_output=True)
 body,_,status=p.stdout.decode('utf8','ignore').rpartition('\n')
 links=[u.urlsplit(u.urljoin(url,l)).path for l in re.findall(r'<a[^>]+href=["\x27]([^"\x27]+)',body,re.I) if not l.startswith(('#','javascript:'))]
 paths=list(dict.fromkeys('/'.join(x[:18] for x in link.split('/')[:4]) for link in links if link.count('/')>=2))
 examples=list(dict.fromkeys(re.findall(r'<a[^>]+href=["\x27]([^"\x27]+)',body,re.I)))
 if host=="mangatoon.mobi": examples=[x for x in examples if "content_id=" in x]
 if host=='www.webtoons.com': examples=[x for x in examples if 'title_no=' in x]
 if host=='www.peppercarrot.com': examples=[x for x in examples if '/webcomic/ep' in x]
 examples=[x for x in examples if re.search(r'/(series|c|manhwa|manga|comic|es|en)/[^/]+|title_no=|content_id=|/truyen/',x)][:6]
 found=0
 if examples:
  page=u.urljoin(url,examples[0])
  if u.urlsplit(page).hostname==host and page.startswith('https://'):
   detail=subprocess.run(['curl','--max-time','12','-s',page],capture_output=True).stdout.decode('utf8','ignore')
   found=len(re.findall(r'href=["\x27][^"\x27]*(?:chapter|episode|capitulo|viewer|/leer/|/r/|readcomic)',detail,re.I))
 return [host,status[:100],len(body),len(links),len(examples),found]
with concurrent.futures.ThreadPoolExecutor(4) as pool:
 report=list(pool.map(probe,hosts+['api.mangadex.org']))
json.dump(report,open('report.json','w'))

# Confirm which public HTML elements a reader can use, without retrieving any page images.
for path in ['/catalogo','/manhwa/lector-omnisciente-99214996766','/manhwa/lector-omnisciente-99214996766/leer/99']:
 html=subprocess.run(['curl','--max-time','12','-s','https://lectorxd.com'+path],capture_output=True).stdout.decode('utf8','ignore')
 print('LXD',path,len(html),len(re.findall(r'/leer/[0-9]',html)),len(re.findall(r'Página [0-9]',html)),len(re.findall(r'href="[^"]*/(?:manhwa|manga)/',html)))
 print('elementos',list(dict.fromkeys(re.findall(r'(?:id|class)="([\w-]*(?:chapter|capitulo|serie|manga|card)[\w-]*)"',html,re.I)))[:35])
