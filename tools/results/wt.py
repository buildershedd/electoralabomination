import re
def clean(c):
    c=re.sub(r'<ref[^>]*/>','',c); c=re.sub(r'<ref.*?</ref>','',c,flags=re.S); c=re.sub(r'<!--.*?-->','',c,flags=re.S)
    c=re.sub(r'\{\{(?:efn|Efn|refn|note|ref|cite)[^{}]*(?:\{\{[^{}]*\}\}[^{}]*)*\}\}','',c)
    c=re.sub(r'\{\{(?:nowrap|small|nobr|abbr|sort|sortname|flag|flagicon|bold|center|right)\|([^{}|]*)(?:\|[^{}]*)?\}\}',r'\1',c)
    c=re.sub(r'\[\[[^\]|]*\|([^\]]*)\]\]',r'\1',c); c=re.sub(r'\[\[([^\]]*)\]\]',r'\1',c)
    c=c.replace("'''",'').replace("''",'').replace('&nbsp;',' '); c=re.sub(r'<[^>]+>','',c)
    return c.strip()
def attr(c):
    # drop "style=... |" in front of a cell
    m=re.match(r'^\s*(?:[\w-]+\s*=\s*(?:"[^"]*"|[^\s|]+)\s*)+\|(?!\|)(.*)$',c,re.S)
    return m.group(1) if m else c
def tables(txt):
    out=[];i=0
    while True:
        a=txt.find('{|',i)
        if a<0: break
        d=0;j=a
        while j<len(txt):
            if txt.startswith('{|',j) and (j==0 or txt[j-1]!='{' ): d+=1;j+=2;continue
            if txt.startswith('|}',j) and not txt.startswith('|}}',j): d-=1;j+=2
            else: j+=1;continue
            if d==0: break
        out.append(txt[a:j]);i=a+2 if d else j
    return out
def rows(t):
    t=re.sub(r'<ref[^>]*/>','',t); t=re.sub(r'<ref.*?</ref>','',t,flags=re.S); t=re.sub(r'<!--.*?-->','',t,flags=re.S)
    out=[]
    for r in re.split(r'\n\|-[^\n]*',t)[1:]:
        cells=[]
        for line in re.split(r'\n(?=[|!])',r):
            line=line.strip('\n')
            if not line or line[0] not in '|!': continue
            for c in re.split(r'\|\||!!',line[1:]): cells.append(clean(attr(c)))
        if cells: out.append(cells)
    return out
def num(c):
    c=c.lstrip('|').replace(',','').replace('−','-').replace('–','').replace('—','').replace('%','').strip()
    m=re.match(r'^-?\d+(\.\d+)?$',c); return float(c) if m else None
