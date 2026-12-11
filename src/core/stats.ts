import { formatDecimal } from './format';
import { isStudy, type Session, type StudySession } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Lokale dag als 'JJJJ-MM-DD'. */
export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Dagen optellen via de kalender (veilig bij zomer-/wintertijd). */
export function addDays(ts: number, n: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

/** Maandag 00:00 van de week van ts. */
export function startOfWeek(ts: number): number {
  const d = new Date(startOfDay(ts));
  const dow = (d.getDay() + 6) % 7; // maandag = 0
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

/** Een "blok" telt mee als het niet vroeg gestopt werd. */
export const countsAsBlock = (s: StudySession) => !s.stoppedEarly;

export interface Summary {
  studyMs: number;
  blocks: number;
  avgFocus: number | null;
  perSubject: { subject: string; ms: number }[];
  tasksTotal: number;
  tasksDone: number;
}

/** Samenvatting van studiesessies die starten in [from, to). */
export function summarize(sessions: Session[], from: number, to: number): Summary {
  const list = sessions.filter(isStudy).filter((s) => s.start >= from && s.start < to);
  const per = new Map<string, number>();
  let studyMs = 0;
  let focusSum = 0;
  let focusN = 0;
  let tasksTotal = 0;
  let tasksDone = 0;
  for (const s of list) {
    studyMs += s.actualMs;
    per.set(s.subject, (per.get(s.subject) ?? 0) + s.actualMs);
    if (s.focus !== undefined) {
      focusSum += s.focus;
      focusN++;
    }
    if (s.task) {
      tasksTotal++;
      if (s.taskDone) tasksDone++;
    }
  }
  return {
    studyMs,
    blocks: list.filter(countsAsBlock).length,
    avgFocus: focusN ? focusSum / focusN : null,
    perSubject: [...per.entries()]
      .map(([subject, ms]) => ({ subject, ms }))
      .sort((a, b) => b.ms - a.ms),
    tasksTotal,
    tasksDone,
  };
}

export function todaySummary(sessions: Session[], now: number): Summary {
  const sod = startOfDay(now);
  return summarize(sessions, sod, addDays(sod, 1));
}

const DAY_LABELS = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];

export interface DayBar {
  key: string;
  label: string;
  ms: number;
  isToday: boolean;
}

/** Studietijd per dag van de huidige week (maandag t.e.m. zondag). */
export function weekBars(sessions: Session[], now: number): DayBar[] {
  const monday = startOfWeek(now);
  const today = dayKey(now);
  const totals = new Map<string, number>();
  for (const s of sessions) {
    if (!isStudy(s)) continue;
    const k = dayKey(s.start);
    totals.set(k, (totals.get(k) ?? 0) + s.actualMs);
  }
  return DAY_LABELS.map((label, i) => {
    const key = dayKey(addDays(monday, i));
    return { key, label, ms: totals.get(key) ?? 0, isToday: key === today };
  });
}

/**
 * Aantal dagen na elkaar gestudeerd. Heb je vandaag nog niet gestudeerd,
 * dan telt de reeks vanaf gisteren (je bent hem nog niet kwijt).
 */
export function streak(sessions: Session[], now: number): number {
  const days = new Set(sessions.filter(isStudy).map((s) => dayKey(s.start)));
  let cursor = startOfDay(now);
  if (!days.has(dayKey(cursor))) cursor = addDays(cursor, -1);
  let n = 0;
  while (days.has(dayKey(cursor))) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

export interface Goal {
  type: 'blocks' | 'hours';
  value: number;
}

export function goalProgress(goal: Goal, today: Summary): { ratio: number; label: string } {
  const target = Math.max(0.5, goal.value);
  if (goal.type === 'hours') {
    const done = today.studyMs / 3_600_000;
    return {
      ratio: Math.min(1, done / target),
      label: `${formatDecimal(done)} / ${formatDecimal(target).replace(/,0$/, '')} u`,
    };
  }
  return {
    ratio: Math.min(1, today.blocks / target),
    label: `${today.blocks} / ${target} ${target === 1 ? 'blok' : 'blokken'}`,
  };
}
