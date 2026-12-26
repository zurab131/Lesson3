import { describe, expect, it } from 'vitest';
import { barCount, BEAT, BEATS, scoreBar, TRACKS } from '../../src/platform/music';
import { MEMORIES } from '../../src/art/memories';
import { dictionaries } from '../../src/i18n';
import { CHAPTER_STARTS, PICTURE_COUNT, PICTURE_SIZE } from '../../src/levels';
import { parseSettings } from '../../src/state/settings';

describe('музыка', () => {
  it('каждый такт тихий, в слышном диапазоне и не слишком плотный', () => {
    for (const track of TRACKS) {
      for (let bar = 0; bar < 200; bar++) {
        const score = scoreBar(track, bar);
        expect(score.length).toBeGreaterThan(3);
        expect(score.length).toBeLessThan(24);
        for (const note of score) {
          expect(note.at).toBeGreaterThanOrEqual(0);
          expect(note.at).toBeLessThan(BEATS);
          expect(note.length).toBeGreaterThan(0);
          expect(note.gain).toBeLessThan(0.1);
          expect(Math.abs(note.pan)).toBeLessThanOrEqual(1);
          expect(note.midi).toBeGreaterThan(40);
          expect(note.midi).toBeLessThan(100);
        }
      }
    }
  });

  it('узор меняется от круга к кругу, но один и тот же такт всегда звучит одинаково', () => {
    for (const track of TRACKS) {
      const circle = (n: number) =>
        Array.from({ length: barCount(track) }, (_, i) => scoreBar(track, n * barCount(track) + i));
      expect(circle(0)).toEqual(circle(0));
      expect(circle(0)).not.toEqual(circle(1));
      expect(barCount(track) * BEATS * BEAT[track]).toBeGreaterThan(20);
    }
  });

  it('настройка музыки проверяется при чтении', () => {
    expect(parseSettings({ music: 'off' }).music).toBe('off');
    expect(parseSettings({ music: 'mist' }).music).toBe('mist');
    expect(parseSettings({ music: 'рок' }).music).toBe('clock');
  });
});

describe('альбом', () => {
  it('у каждой картины и главы есть название на обоих языках', () => {
    for (const t of Object.values(dictionaries)) {
      expect(t.pictures).toHaveLength(PICTURE_COUNT);
      expect(new Set(t.pictures.map(([name]) => name)).size).toBe(PICTURE_COUNT);
      expect(t.chapters).toHaveLength(CHAPTER_STARTS.length);
    }
    expect(MEMORIES.length + 6).toBe(PICTURE_COUNT);
    for (const start of CHAPTER_STARTS) expect(start % PICTURE_SIZE).toBe(0);
  });
});
