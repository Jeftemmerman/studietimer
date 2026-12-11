import { describe, expect, it } from 'vitest';
import * as T from '../src/core/timer';
import { formatClock, formatDuration, formatDecimal } from '../src/core/format';

const MIN = 60_000;
const t0 = new Date(2026, 11, 10, 14, 0).getTime();

describe('timer', () => {
  it('start met de volledige duur', () => {
    const s = T.startPhase('study', 25 * MIN, t0);
    expect(T.isRunning(s)).toBe(true);
    expect(T.remainingMs(s, t0)).toBe(25 * MIN);
    expect(T.progress(s, t0)).toBe(0);
    expect(T.endsAt(s)).toBe(t0 + 25 * MIN);
  });

  it('berekent de verstreken tijd uit tijdstempels', () => {
    const s = T.startPhase('study', 25 * MIN, t0);
    expect(T.elapsedMs(s, t0 + 10 * MIN)).toBe(10 * MIN);
    expect(T.remainingMs(s, t0 + 10 * MIN)).toBe(15 * MIN);
    expect(T.progress(s, t0 + 5 * MIN)).toBeCloseTo(0.2);
  });

  it('bevriest de tijd tijdens een pauze en loopt daarna verder', () => {
    let s = T.startPhase('study', 25 * MIN, t0);
    s = T.pause(s, t0 + 10 * MIN);
    expect(T.isPaused(s)).toBe(true);
    expect(T.endsAt(s)).toBeNull();
    // een uur later is er niets veranderd
    expect(T.remainingMs(s, t0 + 70 * MIN)).toBe(15 * MIN);
    s = T.resume(s, t0 + 70 * MIN);
    expect(T.remainingMs(s, t0 + 75 * MIN)).toBe(10 * MIN);
    expect(T.endsAt(s)).toBe(t0 + 85 * MIN);
  });

  it('togglePause wisselt tussen lopen en pauzeren', () => {
    let s = T.startPhase('break', 5 * MIN, t0, 'short');
    s = T.togglePause(s, t0 + MIN);
    expect(T.isPaused(s)).toBe(true);
    s = T.togglePause(s, t0 + 2 * MIN);
    expect(T.isRunning(s)).toBe(true);
    expect(T.elapsedMs(s, t0 + 2 * MIN)).toBe(MIN);
  });

  it('is correct na slaapstand (grote sprong in de tijd)', () => {
    const s = T.startPhase('study', 25 * MIN, t0);
    const later = t0 + 3 * 60 * MIN;
    expect(T.isFinished(s, later)).toBe(true);
    expect(T.remainingMs(s, later)).toBe(0);
    expect(T.elapsedMs(s, later)).toBe(25 * MIN); // begrensd
    expect(T.progress(s, later)).toBe(1);
  });

  it('geeft nooit negatieve tijd als de klok terugspringt', () => {
    const s = T.startPhase('study', 25 * MIN, t0);
    expect(T.elapsedMs(s, t0 - 5 * MIN)).toBe(0);
    expect(T.remainingMs(s, t0 - 5 * MIN)).toBe(25 * MIN);
  });

  it('idle is nooit klaar en heeft geen eindmoment', () => {
    const s = T.idleTimer();
    expect(T.isFinished(s, t0)).toBe(false);
    expect(T.remainingMs(s, t0)).toBe(0);
    expect(T.endsAt(s)).toBeNull();
    expect(T.pause(s, t0)).toBe(s);
    expect(T.resume(s, t0)).toBe(s);
  });

  it('weigert een duur van 0', () => {
    expect(() => T.startPhase('study', 0, t0)).toThrow();
  });

  it('pauze-type wordt enkel bij pauzes bewaard', () => {
    expect(T.startPhase('study', MIN, t0, 'long').breakType).toBeNull();
    expect(T.startPhase('break', MIN, t0, 'long').breakType).toBe('long');
    expect(T.startPhase('break', MIN, t0).breakType).toBe('short');
  });

  it('ververst precies wanneer de getoonde seconde verandert', () => {
    const s = T.startPhase('study', 25 * MIN, t0);
    expect(T.msUntilDisplayChange(s, t0 + 250)).toBe(750 + 10);
    expect(T.msUntilDisplayChange(s, t0)).toBe(1000 + 10);
    expect(T.msUntilDisplayChange(s, t0 + 25 * MIN)).toBe(0);
  });
});

describe('opmaak', () => {
  it('formatClock rondt naar boven af', () => {
    expect(formatClock(25 * MIN)).toBe('25:00');
    expect(formatClock(1499)).toBe('00:02');
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(-500)).toBe('00:00');
    expect(formatClock(61 * MIN)).toBe('1:01:00');
  });

  it('formatDuration', () => {
    expect(formatDuration(45 * MIN)).toBe('45 min');
    expect(formatDuration(65 * MIN)).toBe('1 u 05');
    expect(formatDuration(120 * MIN)).toBe('2 u');
  });

  it('formatDecimal gebruikt een komma', () => {
    expect(formatDecimal(3.75)).toBe('3,8');
  });
});
