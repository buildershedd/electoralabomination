#!/usr/bin/env python3
"""World place names in the app's languages (src/i18n/worldNames.ts), from Natural Earth's names.

Countries: Natural Earth admin-0 NAME_xx. States and provinces: the Natural Earth admin-1 unit of
the same name, when there is one; otherwise the place's own-language name in its own country's
language (Lombardia in Italian), and its English name elsewhere. Pinyin is written from the Chinese
name with pinyin-data's readings (RAW/pinyin2.txt, mozillazg/pinyin-data pinyin.txt). Languages Natural Earth doesn't have
(Tagalog, Hawaiian, Cherokee, the English dialects) use the English name. Latin and Old English have
their own table, src/i18n/classicNames.ts.
"""
import json, os, re, sys, unicodedata
sys.path.insert(0, os.path.dirname(__file__))
from tables import PLACES, FR_OVERSEAS, SPLIT
RAW = os.environ.get('RAW', '/tmp/world')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LANGS = ['de', 'es', 'fr', 'it', 'pt', 'nl', 'ru', 'he', 'ja', 'ko', 'zh']
OWN = {'DEU': 'de', 'AUT': 'de', 'CHE': None, 'ESP': 'es', 'ITA': 'it', 'FRA': 'fr', 'NLD': 'nl', 'BRA': 'pt', 'ARG': 'es'}
places = json.load(open(os.path.join(RAW, 'places.json')))
a0 = json.load(open(os.path.join(RAW, 'raw/ne_10m_admin_0_countries.geojson')))['features']
a1 = json.load(open(os.path.join(RAW, 'raw/ne_10m_admin_1_states_provinces.geojson')))['features']

def norm(s):
    s = unicodedata.normalize('NFKD', str(s or '')).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'\b(province|region|oblast|krai|republic|of|the|autonomous|okrug|state|voivodeship|municipality|special|administrative|capital|territory|district)\b', ' ', s)
    return re.sub(r'[^a-z]', '', s)

by_iso = {}
for f in a0:
    p = f['properties']
    for k in (p['ISO_A3_EH'], p['ISO_A3'], p['ADM0_A3']):
        if k and k != '-99':
            by_iso.setdefault(k, p)
by_iso['XKX'] = by_iso.get('KOS', by_iso.get('XKX'))
ne1 = {}
for f in a1:
    p = f['properties']
    ne1.setdefault(p['adm0_a3'], []).append(p)
# our place id -> its source (native) name
native = {}
for iso, t in PLACES.items():
    for src, row in t.items():
        native[row[0]] = (iso, src)
for src, row in FR_OVERSEAS.items():
    native[row[0]] = ('FRA', src)

py = {}
for line in open(os.path.join(RAW, 'pinyin2.txt'), encoding='utf8'):
    m = re.match(r'U\+([0-9A-F]+):\s*([^#\s,]+)', line)
    if m:
        py[chr(int(m.group(1), 16))] = m.group(2)
# readings that place names take (the table lists the commonest first)
py.update({'重': 'chóng', '长': 'cháng', '藏': 'zàng', '厦': 'xià', '都': 'dū', '大': 'dà', '区': 'qū', '市': 'shì', '行': 'xíng', '乐': 'lè', '会': 'huì', '沙': 'shā'})

def pinyin(zh):
    out = []
    for ch in zh:
        if ch in py:
            out.append(py[ch])
        elif ch.strip() and not ('一' <= ch <= '鿿'):
            out.append(ch)
    if not out:
        return None
    s = ' '.join(out).replace(' ·', '·').replace('· ', '·')
    return s[0].upper() + s[1:]

def clean(s):
    s = str(s or '').strip()
    return s or None

# where Natural Earth's names can't be matched safely
FIX = {
    'RUMO': {'de': 'Moskau', 'es': 'Moscú', 'fr': 'Moscou', 'it': 'Mosca', 'pt': 'Moscou', 'nl': 'Moskou', 'ru': 'Москва', 'he': 'מוסקבה', 'ja': 'モスクワ', 'ko': '모스크바', 'zh': '莫斯科'},
    'CNHK': {'de': 'Hongkong', 'nl': 'Hongkong', 'ru': 'Гонконг', 'he': 'הונג קונג', 'ja': '香港', 'ko': '홍콩', 'zh': '香港'},
    'CNMO': {'pt': 'Macau', 'ru': 'Макао', 'he': 'מקאו', 'ja': 'マカオ', 'ko': '마카오', 'zh': '澳门', 'it': 'Macao', 'fr': 'Macao', 'es': 'Macao'},
}
out = {l: {} for l in LANGS + ['py']}
missed = []
for p in places:
    pid, en = p['id'], p['name']
    names = {}
    if not p['split']:
        q = by_iso.get(p['iso'])
        if q:
            for l in LANGS:
                names[l] = clean(q.get('NAME_' + l.upper()))
    else:
        iso, src = native[pid]
        a3 = {'CHN': 'CHN'}.get(iso, iso)
        # Natural Earth has provinces, not regions, for Belgium, Spain, Italy and France
        cands = [] if iso in ('BEL', 'ESP', 'ITA', 'FRA') else ne1.get(a3, [])
        hit = None
        for strip in (False, True):
            f = norm if strip else (lambda s: re.sub(r'[^a-z]', '', unicodedata.normalize('NFKD', str(s or '')).encode('ascii', 'ignore').decode().lower()))
            key = {f(en), f(src)}
            for c in cands:
                alts = [c.get('name_en'), c.get('name'), c.get('name_local')] + str(c.get('name_alt') or '').split('|')
                if any(f(a) in key for a in alts if a):
                    hit = c
                    break
            if hit:
                break
        if hit:
            for l in LANGS:
                names[l] = clean(hit.get('name_' + l))
        else:
            missed.append(f'{pid} {en}')
        own = OWN.get(iso)
        if own and not (hit and names.get(own)):
            names[own] = src.split('/')[0] if iso != 'ESP' else src.split('/')[0]
    names.update(FIX.get(pid, {}))
    zh = names.get('zh')
    if zh and p['iso'] == 'CHN':
        for suf in ('维吾尔自治区', '壮族自治区', '回族自治区', '特别行政区', '自治区', '省', '市'):
            if zh.endswith(suf) and len(zh) > len(suf) + 1:
                zh = zh[: -len(suf)]
                break
        names['zh'] = zh
    if zh:
        q = pinyin(zh)
        if q:
            names['py'] = q
    for l, v in names.items():
        if v and v != en:
            out[l][pid] = v

src = '// Generated by tools/gen-world/names.py. Do not edit by hand.\n'
src += '// World place names that differ from English, by language (the rest use the English name).\n'
src += 'export const WORLD_NAMES: Record<string, Record<string, string>> = {\n'
for l, d in out.items():
    src += f'  {l}: {json.dumps(d, ensure_ascii=False, separators=(",", ":"))},\n'
src += '};\n'
open(os.path.join(ROOT, 'src/i18n/worldNames.ts'), 'w').write(src)
print({l: len(d) for l, d in out.items()}, file=sys.stderr)
print('no admin-1 match:', len(missed), missed[:60], file=sys.stderr)
