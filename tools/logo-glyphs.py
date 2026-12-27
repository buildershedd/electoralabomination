# The letter "e" (the icon) and the word "elabs" (the square logo) as outlines, one per logo variant's typeface (all SIL OFL or Apache 2.0 fonts), written to
# src/ui/logoGlyphs.ts. Run from the repository's root, with fontTools, after:
#   npm i --prefix /tmp/lf @fontsource/{gelasio,archivo,source-serif-4,inter,unifrakturcook,ibm-plex-mono,im-fell-english,permanent-marker,roboto,noto-sans,open-sans,atkinson-hyperlegible}
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
F = '/tmp/lf/node_modules/@fontsource/'
w = lambda p, s, st='normal': f'{F}{p}/files/{p}-latin-{s}-{st}.woff2'
FONTS = {
  'georgia': (w('gelasio', 700, 'italic'), 'elab', 'Gelasio Bold Italic'),
  'archivo': (w('archivo', 800), 'elab', 'Archivo ExtraBold'),
  'source': (w('source-serif-4', 700, 'italic'), 'elab', 'Source Serif 4 Bold Italic'),
  'inter': (w('inter', 800), 'elab', 'Inter ExtraBold'),
  'interMid': (w('inter', 600), 'elab', 'Inter SemiBold'),
  'fraktur': (w('unifrakturcook', 700), 'elab', 'UnifrakturCook'),
  'plex': (w('ibm-plex-mono', 600), 'elab', 'IBM Plex Mono SemiBold'),
  'fell': (w('im-fell-english', 400, 'italic'), 'elab', 'IM Fell English Italic'),
  'marker': (w('permanent-marker', 400), 'elab', 'Permanent Marker'),
  'robotoLight': (w('roboto', 300), 'elab', 'Roboto Light'),
  'roboto': (w('roboto', 500), 'elab', 'Roboto Medium'),
  'noto': (w('noto-sans', 700), 'elab', 'Noto Sans Bold'),
  'openLight': (w('open-sans', 300), 'elab', 'Open Sans Light'),
  'open': (w('open-sans', 600), 'elab', 'Open Sans SemiBold'),
  'atkinson': (w('atkinson-hyperlegible', 700), 'elab', 'Atkinson Hyperlegible Bold'),
  'title': ('/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf', 'ELAB', 'Liberation Serif Bold'),
}
out = ['// Made by tools/logo-glyphs.py: the icon\'s "e" and the square logo\'s "elabs" as outlines, so each logo looks the same',
       '// whatever fonts a device has. From open fonts (SIL OFL or Apache 2.0), named beside each. 100 units to',
       '// the em, baseline at y 0.',
       'export interface Word { d: string; w: number; /** the height of its letters above the baseline */ h: number }',
       ]
for const, text in (('ICON', 'e'), ('WORDS', 'elabs')):
  out.append(f'export const {const} = {{')
  for k, (path, word, name) in FONTS.items():
    word = text.upper() if word.isupper() else text
    f = TTFont(path); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm; s = 100 / upm
    x = 0; parts = []; top = 0
    kern = {}
    for ch in word:
        g = cmap[ord(ch)]
        from fontTools.pens.boundsPen import BoundsPen
        bp = BoundsPen(gs); gs[g].draw(bp)
        if bp.bounds: top = max(top, bp.bounds[3] * s)
        pen = SVGPathPen(gs, ntos=lambda v: ('%.1f' % v).rstrip('0').rstrip('.') if '.' in '%.1f' % v else '%.1f' % v)
        gs[g].draw(TransformPen(pen, (s, 0, 0, -s, x * s, 0)))
        parts.append(pen.getCommands())
        x += gs[g].width
    d = ''.join(parts).replace('-0 ', '0 ')
    out.append(f'  /** {name} */')
    out.append(f'  {k}: {{ w: {round(x*s,1)}, h: {round(top,1)}, d: "{d}" }},')
  out.append('} as const satisfies Record<string, Word>;')
open('src/ui/logoGlyphs.ts', 'w').write('\n'.join(out) + '\n')
import os; print(os.path.getsize('src/ui/logoGlyphs.ts'))
