#!/usr/bin/env python3
"""Независимая проверка ста уровней: ни строчки из игры, другой язык и другие алгоритмы.

1. Единственность: точное покрытие (алгоритм X), считает до двух решений.
2. Без угадывания: свой решатель на множествах кандидатов, только приёмы главы.
3. Нужен ли главе её приём: все уровни, кроме двух первых, без него не решаются.
4. Повторы: уровни сравниваются между собой по признакам, не зависящим от поворота и замены цифр.
Запуск: python3 tools/check-levels.py
"""
import re
import sys
from collections import Counter
from itertools import combinations
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / 'src/levels/data.ts'
LEVELS = re.findall(r"^  '([.1-9]+)',$", DATA.read_text('utf8'), re.M)
BOX = {4: (2, 2), 6: (2, 3), 9: (3, 3)}  # высота, ширина
# Глава: первый уровень, приёмы, приём, который глава вводит.
SIMPLE = ['naked', 'box']
FULL = [*SIMPLE, 'line']
CHAPTERS = [
    (1, ['naked'], None), (6, SIMPLE, None), (16, SIMPLE, None), (31, FULL, {'line'}),
    (46, [*FULL, 'locked'], {'locked'}), (61, [*FULL, 'locked', 'sub2'], {'sub2'}),
    (76, [*FULL, 'locked', 'sub2', 'sub3'], {'sub3'}),
    (91, [*FULL, 'locked', 'sub2', 'sub3', 'xwing'], {'xwing'}),
]


def units(n):
    bh, bw = BOX[n]
    rows = [frozenset((r, c) for c in range(n)) for r in range(n)]
    cols = [frozenset((r, c) for r in range(n)) for c in range(n)]
    boxes = [frozenset((r + i, c + j) for i in range(bh) for j in range(bw)) for r in range(0, n, bh) for c in range(0, n, bw)]
    return rows, cols, boxes


def count_solutions(text):
    n = {16: 4, 36: 6, 81: 9}[len(text)]
    bh, bw = BOX[n]
    choices = {}
    for i, ch in enumerate(text):
        r, c = divmod(i, n)
        b = r // bh * (n // bw) + c // bw
        for d in ([int(ch)] if ch != '.' else range(1, n + 1)):
            choices[(r, c, d)] = [('cell', r, c), ('row', r, d), ('col', c, d), ('box', b, d)]
    cover = {}
    for key, needs in choices.items():
        for need in needs:
            cover.setdefault(need, set()).add(key)
    found = 0
    if len(cover) != 4 * n * n:
        return 0

    def search():
        nonlocal found
        if not cover:
            found += 1
            return
        need = min(cover, key=lambda k: len(cover[k]))
        for key in list(cover[need]):
            removed = []
            for a in choices[key]:
                for other in cover[a]:
                    for b in choices[other]:
                        if b != a:
                            cover[b].discard(other)
                removed.append(cover.pop(a))
            search()
            for a in reversed(choices[key]):
                cover[a] = removed.pop()
                for other in cover[a]:
                    for b in choices[other]:
                        if b != a:
                            cover[b].add(other)
            if found > 1:
                return

    search()
    return found


def reason(text, rules):
    """Решает только рассуждением. Возвращает, решено ли поле."""
    n = {16: 4, 36: 6, 81: 9}[len(text)]
    rows, cols, boxes = units(n)
    every = rows + cols + boxes
    cand = {divmod(i, n): {int(ch)} if ch != '.' else set(range(1, n + 1)) for i, ch in enumerate(text)}
    fixed = {k for i, ch in enumerate(text) if ch != '.' for k in [divmod(i, n)]}
    peers = {k: frozenset().union(*(u for u in every if k in u)) - {k} for k in cand}

    def drop(cells, digits):
        changed = False
        for k in cells:
            if cand[k] & digits:
                cand[k] -= digits
                changed = True
        return changed

    def put(k, d):
        cand[k] = {d}
        fixed.add(k)
        drop(peers[k], {d})
        return True

    for k in list(fixed):
        drop(peers[k] - fixed, set(cand[k]))

    def naked():
        return next((put(k, next(iter(cand[k]))) for k in cand if k not in fixed and len(cand[k]) == 1), False)

    def place(where):
        for u in where:
            for d in range(1, n + 1):
                spots = [k for k in u if d in cand[k]]
                if len(spots) == 1 and spots[0] not in fixed:
                    return put(spots[0], d)
        return False

    def locked():
        for a, b in [(x, y) for x in boxes for y in rows + cols] + [(x, y) for x in rows + cols for y in boxes]:
            for d in range(1, n + 1):
                spots = {k for k in a if d in cand[k] and k not in fixed}
                if len(spots) > 1 and spots <= b and drop(b - a, {d}):
                    return True
        return False

    def subsets(size):
        for u in every:
            free = [k for k in u if k not in fixed]
            for group in combinations(free, size):
                digits = set().union(*(cand[k] for k in group))
                if len(digits) == size and drop(set(free) - set(group), digits):
                    return True
            missing = [d for d in range(1, n + 1) if not any(cand[k] == {d} and k in fixed for k in u)]
            for digits in combinations(missing, size):
                group = {k for k in free if cand[k] & set(digits)}
                if len(group) == size and drop(group, set(range(1, n + 1)) - set(digits)):
                    return True
        return False

    def xwing():
        for lines, cross in ((rows, cols), (cols, rows)):
            for d in range(1, n + 1):
                for one, two in combinations(lines, 2):
                    spots = {k for k in one | two if d in cand[k] and k not in fixed}
                    if len(spots & one) == 2 and len(spots & two) == 2:
                        cover = [u for u in cross if u & spots]
                        if len(cover) == 2 and drop((cover[0] | cover[1]) - one - two, {d}):
                            return True
        return False

    steps = {'naked': naked, 'box': lambda: place(boxes), 'line': lambda: place(rows + cols), 'locked': locked,
             'sub2': lambda: subsets(2), 'sub3': lambda: subsets(3), 'xwing': xwing}
    while len(fixed) < n * n:
        if not any(steps[rule]() for rule in rules):
            return False
    return True


def shape(text):
    """Одинаково у поля и любого его поворота, отражения, перестановки линий и замены цифр."""
    n = {16: 4, 36: 6, 81: 9}[len(text)]
    at = [[text[r * n + c] for c in range(n)] for r in range(n)]
    lines = sorted([tuple(sorted(sum(ch != '.' for ch in row) for row in at)), tuple(sorted(sum(row[c] != '.' for row in at) for c in range(n)))])
    return n, tuple(sorted(Counter(text.replace('.', '')).values())), tuple(lines)


bad = []
if len(LEVELS) != 100:
    bad.append(f'уровней {len(LEVELS)}, а нужно 100')
for index, text in enumerate(LEVELS, 1):
    number = max(i for i, (start, *_) in enumerate(CHAPTERS) if start <= index)
    start, rules, new = CHAPTERS[number]
    if count_solutions(text) != 1:
        bad.append(f'{index}: решение не единственное')
    if not reason(text, rules):
        bad.append(f'{index}: приёмов главы {number + 1} не хватает')
    if new and index >= start + 2 and reason(text, [r for r in rules if r not in new]):
        bad.append(f'{index}: решается без приёма главы {number + 1}')
twins = [k for k, v in Counter(map(shape, LEVELS[30:])).items() if v > 1]
print(f'Проверено уровней: {len(LEVELS)}. Совпавших признаков среди новых: {len(twins)} (0 — повторов точно нет).')
print('\n'.join(bad) if bad else 'Все решения единственные, угадывать не нужно, приём каждой главы действительно нужен.')
sys.exit(bool(bad))
