# Переводит цифры и слово GRIDMORO из шрифта Manrope (SIL OFL 1.1) в кривые.
# Запуск: pip install fonttools brotli && python3 tools/make-glyphs.py > src/ui/glyphs.ts
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

def font(weight):
    return TTFont(f'node_modules/@fontsource/manrope/files/manrope-latin-{weight}-normal.woff2')

number = lambda v: f'{v:.2f}'.rstrip('0').rstrip('.')

def outline(f, char, scale, x, y):
    glyphs = f.getGlyphSet()
    pen = SVGPathPen(glyphs, ntos=number)
    glyphs[f.getBestCmap()[ord(char)]].draw(TransformPen(pen, (scale, 0, 0, -scale, x, y)))
    return pen.getCommands()

def bounds(f, char):
    glyphs = f.getGlyphSet()
    pen = BoundsPen(glyphs)
    glyphs[f.getBestCmap()[ord(char)]].draw(pen)
    return pen.bounds

print('// Создано tools/make-glyphs.py из шрифта Manrope (SIL OFL 1.1). Не править вручную.\n')
print('/** Контуры цифр 1–9 на квадрате 24×24: высота цифры 20, середина в точке 12, 12. */')
for name, weight in (('BOLD', 800), ('PLAIN', 600)):
    f = font(weight)
    top = bounds(f, '1')[3]
    print(f'export const {name} = [')
    for char in '123456789':
        x0, _, x1, _ = bounds(f, char)
        s = 20 / top
        print(f"  '{outline(f, char, s, 12 - (x0 + x1) / 2 * s, 22)}',")
    print('] as const;')
f = font(700)
s = 78 / f['head'].unitsPerEm
x = 163.0
word = ''
for char in 'GRIDMORO':
    word += outline(f, char, s, x, 99)
    x += f['hmtx'][f.getBestCmap()[ord(char)]][0] * s - 2.5
print(f"/** Слово GRIDMORO в координатах фирменного знака 690×145. */\nexport const WORDMARK =\n  '{word}';")
