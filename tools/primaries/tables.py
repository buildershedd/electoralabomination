import sys,re
from bs4 import BeautifulSoup
def grid(t):
    """table -> list of rows of cell texts, spans expanded"""
    rows=[]; pend={}
    for tr in t.find_all('tr'):
        if tr.find_parent('table') is not t: continue
        row=[]; c=0
        cells=tr.find_all(['td','th'],recursive=False)
        i=0
        while i<len(cells) or c in pend:
            if c in pend:
                txt,n=pend[c]; row.append(txt)
                if n>1: pend[c]=(txt,n-1)
                else: del pend[c]
                c+=1; continue
            x=cells[i]; i+=1
            for s in x.find_all(['sup','style']): s.decompose()
            txt=re.sub(r'\s+',' ',x.get_text(' ')).strip()
            for k in range(int(x.get('colspan') or 1)):
                row.append(txt)
                if int(x.get('rowspan') or 1)>1: pend[c]=(txt,int(x.get('rowspan'))-1)
                c+=1
        rows.append(row)
    return rows
def tables(f):
    return [grid(t) for t in BeautifulSoup(open(f).read(),'lxml').find_all('table')]
