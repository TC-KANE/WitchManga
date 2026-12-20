import concurrent.futures,subprocess,json,re,urllib.parse as u
hosts=re.findall(r"\['[^']+','([^']+)'",open('catalog.js').read())
def probe(host):
 url='https://'+host+({'www.webtoons.com':'/es/originals','mangatoon.mobi':'/es/','www.moarmanga.com':'/es/','www.peppercarrot.com':'/es/','api.mangadex.org':'/manga?limit=1'}.get(host,'/'))
 p=subprocess.run(['curl','--proto','=https','--proto-redir','=https','--max-redirs','3','--max-time','18','-sSL','-w','\\n%{http_code} %{url_effective}',url],capture_output=True)
 body,_,status=p.stdout.decode('utf8','ignore').rpartition('\n')
 links=[u.urlsplit(u.urljoin(url,l)).path for l in re.findall(r'<a[^>]+href=["\x27]([^"\x27]+)',body,re.I) if not l.startswith(('#','javascript:'))]
 paths=list(dict.fromkeys('/'.join(x[:18] for x in link.split('/')[:4]) for link in links if link.count('/')>=2))
 return [host,status[:100],len(body),len(links),paths[:6]]
with concurrent.futures.ThreadPoolExecutor(4) as pool:
 report=list(pool.map(probe,hosts+['api.mangadex.org']))
json.dump(report,open('report.json','w'))
