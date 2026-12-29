import { describe, expect, it } from 'vitest';
import { BEAT, BEATS, barCount, scoreBar, TRACKS } from '../../src/platform/music';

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
          expect(note.midi).toBeGreaterThanOrEqual(36);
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
});
