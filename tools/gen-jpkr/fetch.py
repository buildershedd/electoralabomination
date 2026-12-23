"""1. Fetch what the other scripts read (Wikipedia, CC BY-SA 4.0): python3 fetch.py <folder>
Japan's 289 constituency pages and 11 block pages, South Korea's 17 results pages, and the English articles
on the two 2024 elections (prefectures' and provinces' list votes)."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.join(ROOT, "tools/results")]
os.chdir(sys.argv[1]); os.makedirs("work", exist_ok=True)
import json,re,urllib.request,urllib.parse,time
UA="ElectoralAbomination data tools (github.com/buildershedd)"
def api(lang,**p):
    p.update(format='json',formatversion=2,maxlag=5)
    for k in range(6):
        try:
            r=urllib.request.Request(f'https://{lang}.wikipedia.org/w/api.php',data=urllib.parse.urlencode(p).encode(),headers={'User-Agent':UA})
            return json.load(urllib.request.urlopen(r,timeout=90))
        except Exception as e:
            print('wait',e); time.sleep(8*(k+1))
def pages(lang,titles):
    out={}; miss=[]
    for i in range(0,len(titles),20):
        q=api(lang,action='query',prop='revisions',rvprop='content',rvslots='main',redirects=1,titles='|'.join(titles[i:i+20]))['query']
        back={}
        for k in ('normalized','redirects'):
            for x in q.get(k,[]): back[x['to']]=back.get(x['from'],x['from'])
        for p in q['pages']:
            if 'revisions' in p: out[back.get(p['title'],p['title'])]=p['revisions'][0]['slots']['main']['content']
            else: miss.append(p['title'])
        time.sleep(1.5)
    print('missing',len(miss),miss[:5]); return out

ku=[l.strip() for l in open('senkyoku2022/assets/kunames.txt') if l.strip()]
def title(k):
    a,n=re.match(r'^(.*?)(\d+)区$',k).groups()
    a+={'北海道':'','東京':'都','大阪':'府','京都':'府'}.get(a,'県'); return f'{a}第{n}区'
save=lambda f,o: json.dump(o,open(f,'w'),ensure_ascii=False)
save('jp_pages.json',pages('ja',[title(k) for k in ku]))
save('jp_blocks.json',pages('ja',['比例'+b+'ブロック' for b in '北海道 東北 北関東 南関東 東京 北陸信越 東海 近畿 中国 四国 九州'.split()]))
R='서울특별시 부산광역시 대구광역시 인천광역시 광주광역시 대전광역시 울산광역시 세종특별자치시 경기도 강원특별자치도 충청북도 충청남도 전북특별자치도 전라남도 경상북도 경상남도 제주특별자치도'.split()
save('kr_pages.json',pages('ko',['대한민국 제22대 국회의원 선거 '+r for r in R]))
for f,t in (('jp2024.txt','2024 Japanese general election'),('kr2024.txt','2024 South Korean legislative election')): open(f,'w').write(pages('en',[t])[t])
