/**
 * Timer als pure toestandsmachine, gebaseerd op tijdstempels.
 *
 * We tellen nooit seconden op. We bewaren alleen wanneer het huidige
 * "lopende stuk" begon (runningSince) en hoeveel tijd er in eerdere stukken
 * al verstreken was (accumulatedMs). De resterende tijd wordt telkens opnieuw
 * berekend uit de wandklok (Date.now()). Daardoor klopt de timer ook na
 * slaapstand, een verborgen venster of een herstart van de app.
 */
import type { BreakType, Phase } from './types';

export interface TimerState {
  phase: Phase;
  breakType: BreakType | null;
  durationMs: number;
  /** Wanneer deze fase begon (voor de sessiegeschiedenis). */
  phaseStartedAt: number | null;
  /** Begin van het huidige lopende stuk; null = gepauzeerd of idle. */
  runningSince: number | null;
  /** Verstreken tijd uit eerdere (afgesloten) stukken. */
  accumulatedMs: number;
}

export function idleTimer(): TimerState {
  return {
    phase: 'idle',
    breakType: null,
    durationMs: 0,
    phaseStartedAt: null,
    runningSince: null,
    accumulatedMs: 0,
  };
}

export function startPhase(
  phase: 'study' | 'break',
  durationMs: number,
  now: number,
  breakType: BreakType | null = null,
): TimerState {
  if (!(durationMs > 0)) throw new Error('De duur moet groter dan 0 zijn.');
  return {
    phase,
    breakType: phase === 'break' ? (breakType ?? 'short') : null,
    durationMs,
    phaseStartedAt: now,
    runningSince: now,
    accumulatedMs: 0,
  };
}

export const isRunning = (s: TimerState) => s.phase !== 'idle' && s.runningSince !== null;
export const isPaused = (s: TimerState) => s.phase !== 'idle' && s.runningSince === null;

/** Verstreken tijd, begrensd tussen 0 en de duur. Een klok die terugspringt geeft nooit negatieve tijd. */
export function elapsedMs(s: TimerState, now: number): number {
  if (s.phase === 'idle') return 0;
  const live = s.runningSince === null ? 0 : Math.max(0, now - s.runningSince);
  return Math.min(s.durationMs, s.accumulatedMs + live);
}

export function remainingMs(s: TimerState, now: number): number {
  return s.phase === 'idle' ? 0 : s.durationMs - elapsedMs(s, now);
}

export function progress(s: TimerState, now: number): number {
  return s.durationMs > 0 ? elapsedMs(s, now) / s.durationMs : 0;
}

export function isFinished(s: TimerState, now: number): boolean {
  return s.phase !== 'idle' && remainingMs(s, now) <= 0;
}

/** Exact eindmoment (wandklok) als de timer loopt, anders null. */
export function endsAt(s: TimerState): number | null {
  if (s.runningSince === null || s.phase === 'idle') return null;
  return s.runningSince + (s.durationMs - s.accumulatedMs);
}

export function pause(s: TimerState, now: number): TimerState {
  if (!isRunning(s)) return s;
  return { ...s, accumulatedMs: elapsedMs(s, now), runningSince: null };
}

export function resume(s: TimerState, now: number): TimerState {
  if (!isPaused(s)) return s;
  return { ...s, runningSince: now };
}

export function togglePause(s: TimerState, now: number): TimerState {
  return isRunning(s) ? pause(s, now) : resume(s, now);
}

/**
 * Hoeveel ms tot de getoonde seconde verandert (we tonen naar boven afgerond).
 * Zo verversen we precies 1x per seconde, op het juiste moment.
 */
export function msUntilDisplayChange(s: TimerState, now: number): number {
  const r = remainingMs(s, now);
  if (r <= 0) return 0;
  return (r % 1000 || 1000) + 10;
}
