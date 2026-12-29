"""Переносит знак GRIDMORO и иконку «Последнего сигнала» из design/brand в игру и в Android.

Знак взят из утверждённого комплекта без изменений, буквы и цифры
переведены в контуры, чтобы не зависеть от шрифта.
Запуск из корня проекта: python3 tools/make-brand.py  (нужны fonttools и brotli)
"""
import re
from pathlib import Path
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

BRAND = Path('design/brand')
DRAWABLE = Path('android/app/src/main/res/drawable')
font = TTFont('node_modules/@fontsource/manrope/files/manrope-latin-700-normal.woff2')
glyphs, cmap, upem = font.getGlyphSet(), font.getBestCmap(), font['head'].unitsPerEm

num = lambda v: f'{v:.2f}'.rstrip('0').rstrip('.')


def rounded(x, y, w, h, r):
    if not r:
        return f'M{num(x)},{num(y)}h{num(w)}v{num(h)}h{num(-w)}z'
    r, a, b = min(r, w / 2), w - 2 * r, h - 2 * r
    arc = lambda dx, dy: f'a{num(r)},{num(r)} 0 0 1 {num(dx)},{num(dy)}'
    return (f'M{num(x + r)},{num(y)}h{num(a)}{arc(r, r)}v{num(b)}{arc(-r, r)}'
            f'h{num(-a)}{arc(-r, -r)}v{num(-b)}{arc(r, -r)}z')


def text(value, x, y, size, spacing=0, middle=False):
    k = size / upem
    if middle:
        x -= sum(glyphs[cmap[ord(c)]].width * k for c in value) / 2
    out = ''
    for c in value:
        pen = SVGPathPen(glyphs, num)
        glyphs[cmap[ord(c)]].draw(TransformPen(pen, (k, 0, 0, -k, x, y)))
        out += pen.getCommands()
        x += glyphs[cmap[ord(c)]].width * k + spacing
    return out


def shapes(svg):
    """Плоский список фигур: (сдвиги и поворот, путь, заливка, обводка)."""
    found, groups = [], []
    for tag in re.finditer(r'<(/?)(g|rect|circle|path|text)\b([^>]*)>(?:([^<]*)</text>)?', svg):
        closing, name, body, content = tag.groups()
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', body))
        f = lambda key: float(a.get(key, 0))
        if name == 'g':
            groups.pop() if closing else groups.append(a['transform'])
            continue
        if name == 'rect':
            d = rounded(f('x'), f('y'), f('width'), f('height'), f('rx'))
        elif name == 'circle':
            r = num(f('r'))
            d = f"M{num(f('cx') - f('r'))},{num(f('cy'))}a{r},{r} 0 1 1 {num(2 * f('r'))},0a{r},{r} 0 1 1 {num(-2 * f('r'))},0z"
        elif name == 'text':
            d = text(content, f('x'), f('y'), f('font-size'), f('letter-spacing'), a.get('text-anchor') == 'middle')
        else:
            d = a['d']
        found.append((tuple(groups), d, a['fill'], (a['stroke'], a['stroke-width']) if 'stroke' in a else None))
    return found


def to_svg(items):
    out = ''
    for groups, d, fill, stroke in items:
        line = f' stroke="{stroke[0]}" stroke-width="{stroke[1]}" stroke-linecap="round" stroke-linejoin="round"' if stroke else ''
        node = f'<path d="{d}" fill="{fill}"{line}/>'
        for g in reversed(groups):
            node = f'<g transform="{g}">{node}</g>'
        out += node
    return re.sub(r'\d+\.\d{3,}', lambda m: num(float(m[0])), out)


def group(transform):
    a = {}
    for name, args in re.findall(r'(\w+)\(([^)]*)\)', transform):
        v = [float(n) for n in args.split(',')]
        if name == 'translate':
            a.update(translateX=v[0], translateY=v[1])
        elif name == 'scale':
            a.update(scaleX=v[0], scaleY=v[0])
        else:
            a.update(rotation=v[0], pivotX=v[1], pivotY=v[2])
    return '<group ' + ' '.join(f'android:{k}="{num(v)}"' for k, v in a.items()) + '>'


def to_android(name, items, size, note):
    out = (f'<?xml version="1.0" encoding="utf-8"?>\n<!-- {note} Строится: tools/make-brand.py -->\n'
           '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
           f'    android:width="{size}dp"\n    android:height="{size}dp"\n'
           f'    android:viewportWidth="{size}"\n    android:viewportHeight="{size}">\n')
    for groups, d, fill, stroke in items:
        line = (f' android:strokeColor="{stroke[0]}" android:strokeWidth="{stroke[1]}"'
                ' android:strokeLineCap="round" android:strokeLineJoin="round"') if stroke else ''
        out += '    ' + ''.join(map(group, groups))
        out += f'<path android:fillColor="{'#00000000' if fill == 'none' else fill}"{line} android:pathData="{d}" />' + '</group>' * len(groups) + '\n'
    (DRAWABLE / f'{name}.xml').write_text(out + '</vector>\n')


read = lambda name: shapes((BRAND / f'{name}.svg').read_text())
mark, word, signal = read('brandmark'), read('wordmark'), read('signal')

to_android('ic_launcher_foreground', read('signal_adaptive_foreground'), 108, 'Иконка «Последнего сигнала».')
# Знак в середине круга, который показывает системная заставка.
to_android('ic_splash', [(('translate(67.2,67.2) scale(0.3)', *g), d, f, s) for g, d, f, s in mark], 288, 'Знак GRIDMORO.')

to_android('ic_launcher_monochrome', read('signal_adaptive_monochrome'), 108, 'Одноцветная иконка для тем Android.')

Path('src/art/brand.ts').write_text(f"""// Файл строит tools/make-brand.py из design/brand. Руками не править.
/** Знак GRIDMORO, поле 512×512. */
export const MARK = '{to_svg(mark)}';
/** Надпись GRIDMORO без знака, поле 500×80. */
export const WORD = '{to_svg([((), text('GRIDMORO', 0, 68, 78, -2.5), 'currentColor', None)])}';
/** Иконка «Последнего сигнала», поле 512×512. */
export const GAME = '{to_svg(signal)}';
""")
w = sum(glyphs[cmap[ord(c)]].width * 78 / upem - 2.5 for c in 'GRIDMORO')
print('ширина надписи', w)
