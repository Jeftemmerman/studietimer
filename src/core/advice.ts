/**
 * Slimme adviezen, puur op regels gebaseerd (geen AI).
 * Alle grenzen komen uit src/config.ts. Uitleg per regel: zie README.
 */
import { CONFIG, type Config, type Tip } from '../config';
import { startOfDay } from './stats';
import { clamp, isStudy, type BreakType, type Session } from './types';

export interface StudyAdvice {
  minutes: number;
  reason: string;
}

export interface BreakAdvice {
  type: BreakType;
  minutes: number;
  reason: string;
  /** Extra boodschap voor de dag (bv. na 6 uur: stoppen). */
  dayMessage?: string;
}

export const BREAK_LABELS: Record<BreakType, string> = {
  short: 'Korte pauze',
  long: 'Lange pauze',
  meal: 'Maaltijdpauze',
};

const byStart = (a: Session, b: Session) => a.start - b.start;

export function isLate(now: Date, cfg: Config = CONFIG): boolean {
  const h = now.getHours();
  return h >= cfg.study.lateHour || h < cfg.study.lateUntilHour;
}

/**
 * Advies voor de duur van het volgende studieblok.
 *
 * Basis = geplande duur van je vorige blok (of de standaard als er geen is).
 * 1. Vorig blok vroeg gestopt of focus <= lowFocus  -> stepMin korter (min. minMin)
 * 2. Anders: gemiddelde focus van de laatste focusWindow beoordeelde blokken
 *    >= highFocus                                    -> stepMin langer (max. maxMin)
 * 3. Na lateHour (of voor lateUntilHour)            -> maximaal lateMaxMin
 */
export function adviseStudy(sessions: Session[], now: Date, cfg: Config = CONFIG): StudyAdvice {
  const c = cfg.study;
  const studies = sessions.filter(isStudy).sort(byStart);
  const last = studies.at(-1);
  let minutes: number;
  let reason: string;

  if (!last) {
    minutes = c.defaultMin;
    reason = `Een standaardblok van ${c.defaultMin} min om te beginnen.`;
  } else {
    const base = clamp(last.plannedMin, c.minMin, c.maxMin);
    const lowFocus = last.focus !== undefined && last.focus <= c.lowFocus;
    const rated = studies.filter((s) => s.focus !== undefined).slice(-c.focusWindow);
    const avg = rated.reduce((sum, s) => sum + (s.focus ?? 0), 0) / (rated.length || 1);

    if (last.stoppedEarly || lowFocus) {
      minutes = clamp(base - c.stepMin, c.minMin, c.maxMin);
      reason = last.stoppedEarly
        ? 'Je stopte je vorige blok vroeg, dus iets korter.'
        : 'Je focus was laag in je vorige blok, dus iets korter.';
      if (minutes === base) reason += ` Korter dan ${c.minMin} min raden we niet aan.`;
    } else if (rated.length >= c.focusWindow && avg >= c.highFocus) {
      minutes = clamp(base + c.stepMin, c.minMin, c.maxMin);
      reason =
        minutes > base
          ? `Je laatste ${c.focusWindow} sessies had je een hoge focus.`
          : `Je focus is hoog, maar ${c.maxMin} min is het maximum.`;
    } else {
      minutes = base;
      reason = 'Even lang als je vorige blok.';
    }
  }

  if (isLate(now, cfg) && minutes > c.lateMaxMin) {
    minutes = Math.max(c.minMin, c.lateMaxMin);
    reason += ` Het is na ${c.lateHour}u, dus een korter blok.`;
  }

  return { minutes, reason };
}

/** Totale studietijd van vandaag in minuten. */
export function studyMinutesToday(sessions: Session[], now: number): number {
  const sod = startOfDay(now);
  return (
    sessions.filter(isStudy).filter((s) => s.start >= sod && s.start <= now).reduce((a, s) => a + s.actualMs, 0) /
    60000
  );
}

/** Vriendelijke boodschap als je vandaag al heel lang studeerde, anders null. */
export function dayMessage(sessions: Session[], now: number, cfg: Config = CONFIG): string | null {
  const total = studyMinutesToday(sessions, now);
  if (total >= cfg.day.stopAfterMin) {
    return `Je hebt vandaag al meer dan ${cfg.day.stopAfterMin / 60} uur gestudeerd. Knap werk! Gun je hoofd nu rust: het is tijd om te stoppen.`;
  }
  return null;
}

/**
 * Advies voor de pauze, net nadat een studieblok werd bewaard.
 *
 * - Lengte: basisduur ± 1 min per studyMinPerBreakMin dat het vorige blok
 *   langer/korter was dan het standaardblok.
 * - Na longEvery volwaardige blokken sinds de laatste lange pauze: lange pauze.
 * - Vandaag al >= mealAfterMin gestudeerd en nog geen maaltijdpauze: maaltijd.
 * - Vandaag al >= stopAfterMin: dayMessage om te stoppen.
 */
export function adviseBreak(sessions: Session[], now: Date, cfg: Config = CONFIG): BreakAdvice {
  const nowMs = now.getTime();
  const sod = startOfDay(nowMs);
  const b = cfg.breaks;
  const today = sessions.filter((s) => s.start >= sod && s.start <= nowMs).sort(byStart);
  const todayStudies = today.filter(isStudy);
  const totalMin = todayStudies.reduce((a, s) => a + s.actualMs, 0) / 60000;

  const last = todayStudies.at(-1) ?? sessions.filter(isStudy).sort(byStart).at(-1);
  const prevMin = last ? last.actualMs / 60000 : cfg.study.defaultMin;
  const extra = Math.round((prevMin - cfg.study.defaultMin) / b.studyMinPerBreakMin);

  let lastLongIdx = -1;
  today.forEach((s, i) => {
    if (s.kind === 'break' && s.breakType !== 'short') lastLongIdx = i;
  });
  const blocksSinceLong = today
    .slice(lastLongIdx + 1)
    .filter((s) => isStudy(s) && !s.stoppedEarly).length;
  const mealTaken = today.some((s) => s.kind === 'break' && s.breakType === 'meal');
  const msg = dayMessage(sessions, nowMs, cfg) ?? undefined;

  if (totalMin >= cfg.day.mealAfterMin && !mealTaken) {
    return {
      type: 'meal',
      minutes: b.mealMin,
      reason: `Je studeerde vandaag al meer dan ${cfg.day.mealAfterMin / 60} uur. Tijd voor een maaltijd of een lange pauze.`,
      dayMessage: msg,
    };
  }
  if (blocksSinceLong >= b.longEvery) {
    return {
      type: 'long',
      minutes: clamp(b.longMin + extra, b.longMinMin, b.longMaxMin),
      reason: `Je hebt ${blocksSinceLong} blokken gedaan. Tijd voor een lange pauze.`,
      dayMessage: msg,
    };
  }
  return {
    type: 'short',
    minutes: clamp(b.shortMin + extra, b.shortMinMin, b.shortMaxMin),
    reason: `Korte pauze na een blok van ${Math.round(prevMin)} min.`,
    dayMessage: msg,
  };
}

/** Willekeurige tip, nooit dezelfde als de vorige. */
export function pickTip(tips: Tip[], lastId: string | null, rand: () => number = Math.random): Tip {
  const pool = tips.length > 1 ? tips.filter((t) => t.id !== lastId) : tips;
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}

export function tipById(id: string, tips: Tip[] = CONFIG.tips): Tip {
  return tips.find((t) => t.id === id) ?? tips[0];
}
