#!/usr/bin/env python3
"""Независимая проверка: все 100 уровней очищаются.

Правила здесь написаны заново по тексту «Как играть», из игры не взято ни строчки кода.
Берутся только сами поля (src/levels/data.ts) и записанные решения (tests/fixtures/solutions.json).
Запуск из папки игры: python3 tools/prove-levels.py > docs/level-proof.tsv
"""
import json
import re
import sys

WIDTH = 9
source = open('src/levels/data.ts', encoding='utf-8').read()
levels = [(text, int(limit)) for text, limit in re.findall(r"\['([1-9]+)',\s*(\d+)\]", source)]
answers = json.load(open('tests/fixtures/solutions.json', encoding='utf-8'))['levels']


def sees(sheet, a, b):
    """Каким путём числа видят друг друга: чтение подряд, столбец или диагональ. None — не видят."""
    (ra, ca), (rb, cb) = divmod(a, WIDTH), divmod(b, WIDTH)
    ways = [('ряд' if ra == rb else 'переход', list(range(a + 1, b)))]
    down = rb - ra
    if down > 0 and ca == cb:
        ways.append(('столбец', [r * WIDTH + ca for r in range(ra + 1, rb)]))
    if down > 0 and abs(cb - ca) == down:
        side = 1 if cb > ca else -1
        ways.append(('диагональ', [(ra + k) * WIDTH + ca + side * k for k in range(1, down)]))
    free = [(len(cells), name) for name, cells in ways if all(sheet[c] == 0 for c in cells)]
    return min(free) if free else None


def any_pair(sheet):
    full = [i for i, v in enumerate(sheet) if v]
    return any((sheet[a] == sheet[b] or sheet[a] + sheet[b] == 10) and sees(sheet, a, b)
               for k, a in enumerate(full) for b in full[k + 1:])


def play(number, text, limit, answer):
    sheet = [int(c) for c in text]
    added = score = 0
    longest = 0
    used = {'ряд': 0, 'переход': 0, 'столбец': 0, 'диагональ': 0}
    for move in answer.split():
        if move == '+':
            assert not any_pair(sheet), f'{number}: числа добавлены, хотя пара есть'
            assert added < limit, f'{number}: добавлений больше разрешённого'
            sheet += [v for v in sheet if v]
            added += 1
            continue
        a, b = sorted(map(int, move.split('-')))
        assert a != b and sheet[a] and sheet[b], f'{number}: {move} — пустая клетка'
        assert sheet[a] == sheet[b] or sheet[a] + sheet[b] == 10, f'{number}: {move} — не пара'
        way = sees(sheet, a, b)
        assert way, f'{number}: {move} — между числами есть число'
        used[way[1]] += 1
        longest = max(longest, way[0])
        sheet[a] = sheet[b] = 0
        score += 10
        for row in {a // WIDTH, b // WIDTH}:
            cells = sheet[row * WIDTH:(row + 1) * WIDTH]
            if len(cells) == WIDTH and not any(cells):
                score += 50
    assert not any(sheet), f'{number}: поле не пустое'
    return added, score + 200 + 100 * (limit - added), longest, used


assert len(levels) == len(answers) == 100, (len(levels), len(answers))
print('уровень\tчисел\tдобавлений можно\tпотрачено\tочки\tрядом/ряд\tпереход\tстолбец\tдиагональ\tсамый длинный пропуск\tитог\tрешение')
for i, ((text, limit), answer) in enumerate(zip(levels, answers), 1):
    added, score, longest, used = play(i, text, limit, answer)
    print(i, len(text), limit, added, score, *used.values(), longest, 'очищен', answer, sep='\t')
print('Очищены все 100 уровней', file=sys.stderr)
