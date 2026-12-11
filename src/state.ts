import { CONFIG } from './config';
import type { BreakAdvice } from './core/advice';
import type { Goal } from './core/stats';
import { idleTimer, type TimerState } from './core/timer';
import type { Session } from './core/types';

export type Theme = 'system' | 'light' | 'dark';
export interface Size {
  w: number;
  h: number;
}

export interface Settings {
  subjects: string[];
  volume: number; // 0..1
  silent: boolean;
  theme: Theme;
  accent: string;
  goal: Goal;
  breakLock: boolean;
}

/** Alles wat lokaal bewaard wordt (en in een back-up zit). */
export interface AppData {
  version: 2;
  settings: Settings;
  sessions: Session[];
  timer: TimerState;
  subject: string;
  /** Taakje voor het (volgende/huidige) blok */
  task: string;
  /** Zelf gekozen duur; null = advies volgen */
  customMin: number | null;
  /** Sessie die nog een focusscore moet krijgen */
  pendingRatingId: string | null;
  breakInfo: { advice: BreakAdvice; tipId: string } | null;
  lastTipId: string | null;
  /** Laatste grootte van het zwevende venster */
  floatingSize: Size;
  /** Online leaderbord: bijnaam en groep (de login zelf zit niet in back-ups) */
  online: OnlineState;
}

export interface OnlineState {
  nickname: string;
  group: { code: string; name: string } | null;
}

function migrateOnline(raw: unknown): OnlineState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<OnlineState>;
  const g = r.group;
  return {
    nickname: typeof r.nickname === 'string' ? r.nickname : '',
    group:
      g && typeof g === 'object' && typeof g.code === 'string' && typeof g.name === 'string'
        ? { code: g.code, name: g.name }
        : null,
  };
}

export function defaultData(): AppData {
  const d = CONFIG.defaults;
  return {
    version: 2,
    settings: {
      subjects: [...d.subjects],
      volume: d.volume,
      silent: false,
      theme: 'system',
      accent: d.accent,
      goal: { ...d.goal },
      breakLock: d.breakLock,
    },
    sessions: [],
    timer: idleTimer(),
    subject: d.subjects[0] ?? '',
    task: '',
    customMin: null,
    pendingRatingId: null,
    breakInfo: null,
    lastTipId: null,
    floatingSize: { ...CONFIG.window.floating },
    online: { nickname: '', group: null },
  };
}

/** Herkent een bewaard object of back-up van deze app. */
export function looksLikeAppData(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Partial<AppData>;
  return Array.isArray(r.sessions) && typeof r.settings === 'object' && r.settings !== null;
}

/** Voegt bewaarde data samen met de standaardwaarden (robuust tegen oude/kapotte gegevens). */
export function migrate(raw: unknown): AppData {
  const def = defaultData();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<AppData>;
  const timerOk = r.timer && typeof r.timer === 'object' && typeof r.timer.phase === 'string';
  const size = r.floatingSize;
  const settings = { ...def.settings, ...(r.settings ?? {}) } as Settings & Record<string, unknown>;
  delete settings.globalShortcut; // bestond in versie 1
  return {
    ...def,
    subject: typeof r.subject === 'string' ? r.subject : def.subject,
    task: typeof r.task === 'string' ? r.task : '',
    customMin: typeof r.customMin === 'number' ? r.customMin : null,
    pendingRatingId: typeof r.pendingRatingId === 'string' ? r.pendingRatingId : null,
    breakInfo: r.breakInfo ?? null,
    lastTipId: typeof r.lastTipId === 'string' ? r.lastTipId : null,
    settings: { ...settings, goal: { ...def.settings.goal, ...(r.settings?.goal ?? {}) } },
    sessions: Array.isArray(r.sessions) ? r.sessions : [],
    timer: timerOk ? (r.timer as TimerState) : def.timer,
    floatingSize: size && size.w > 0 && size.h > 0 ? size : def.floatingSize,
    online: migrateOnline(r.online),
  };
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
