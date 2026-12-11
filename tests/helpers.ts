import type { BreakSession, BreakType, StudySession } from '../src/core/types';

export const MIN = 60_000;
let counter = 0;

/** Tijdstip op 10 december 2026 (een donderdag), lokale tijd. */
export const at = (h: number, m = 0, day = 10) => new Date(2026, 11, day, h, m).getTime();

export function study(
  start: number,
  plannedMin: number,
  opts: Partial<Pick<StudySession, 'focus' | 'stoppedEarly' | 'subject' | 'task' | 'taskDone'>> & {
    actualMin?: number;
  } = {},
): StudySession {
  const actualMs = (opts.actualMin ?? plannedMin) * MIN;
  return {
    id: `s${++counter}`,
    kind: 'study',
    subject: opts.subject ?? 'Anatomie',
    start,
    end: start + actualMs,
    plannedMin,
    actualMs,
    stoppedEarly: opts.stoppedEarly ?? false,
    focus: opts.focus,
    task: opts.task,
    taskDone: opts.taskDone,
  };
}

export function brk(start: number, breakType: BreakType, min: number): BreakSession {
  return {
    id: `b${++counter}`,
    kind: 'break',
    breakType,
    start,
    end: start + min * MIN,
    plannedMin: min,
    actualMs: min * MIN,
  };
}
