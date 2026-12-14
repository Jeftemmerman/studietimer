/** Rangen, scores en leaderbord: pure functies (getest in tests/social.test.ts). */
import { CONFIG } from '../config';
import { addDays, startOfWeek, streak, summarize } from './stats';
import type { Session } from './types';

export interface Rank {
  index: number;
  name: string;
  /** Uren nodig voor de volgende rang (null = hoogste rang) */
  nextHours: number | null;
  nextName: string | null;
  /** 0..1 voortgang naar de volgende rang */
  progress: number;
}

export function rankFor(totalMinutes: number, ranks = CONFIG.ranks): Rank {
  const hours = Math.max(0, totalMinutes) / 60;
  let i = 0;
  while (i + 1 < ranks.length && hours >= ranks[i + 1].hours) i++;
  const cur = ranks[i];
  const next = ranks[i + 1];
  return {
    index: i,
    name: cur.name,
    nextHours: next ? next.hours : null,
    nextName: next ? next.name : null,
    progress: next ? Math.min(1, (hours - cur.hours) / (next.hours - cur.hours)) : 1,
  };
}

/** 'JJJJ-MM-DD' van de maandag van deze week (lokale tijd). */
export function weekStartKey(now: number): string {
  const d = new Date(startOfWeek(now));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export interface Score {
  week_start: string;
  week_minutes: number;
  week_blocks: number;
  total_minutes: number;
  streak: number;
}

/** Wat er van jou online komt: enkel deze getallen (geen vakken, taken of tijdstippen). */
export function computeScore(sessions: Session[], now: number): Score {
  const sow = startOfWeek(now);
  const week = summarize(sessions, sow, addDays(sow, 7));
  const all = summarize(sessions, 0, Infinity);
  return {
    week_start: weekStartKey(now),
    week_minutes: Math.min(10080, Math.floor(week.studyMs / 60000)),
    week_blocks: Math.min(1000, week.blocks),
    total_minutes: Math.min(9_999_999, Math.floor(all.studyMs / 60000)),
    streak: Math.min(10000, streak(sessions, now)),
  };
}

export interface MemberRow extends Score {
  user_id: string;
  nickname: string;
  updated_at: string;
}

export interface BoardEntry {
  place: number;
  userId: string;
  nickname: string;
  weekMinutes: number;
  weekBlocks: number;
  totalMinutes: number;
  streak: number;
  rank: Rank;
  isMe: boolean;
}

/**
 * Sorteer op totale studietijd (telt altijd op, reset nooit).
 * Bij gelijke stand beslist de tijd van deze week. Wie deze week nog niets
 * doorstuurde, heeft 0 minuten deze week. Gelijke totaaltijd = gedeelde plaats.
 */
export function buildBoard(rows: MemberRow[], myId: string | null, now: number): BoardEntry[] {
  const thisWeek = weekStartKey(now);
  const list = rows.map((r) => {
    const current = r.week_start === thisWeek;
    return {
      place: 0,
      userId: r.user_id,
      nickname: r.nickname,
      weekMinutes: current ? r.week_minutes : 0,
      weekBlocks: current ? r.week_blocks : 0,
      totalMinutes: r.total_minutes,
      streak: r.streak,
      rank: rankFor(r.total_minutes),
      isMe: r.user_id === myId,
    };
  });
  list.sort((a, b) => b.totalMinutes - a.totalMinutes || b.weekMinutes - a.weekMinutes || a.nickname.localeCompare(b.nickname));
  list.forEach((e, i) => {
    e.place = i > 0 && list[i - 1].totalMinutes === e.totalMinutes ? list[i - 1].place : i + 1;
  });
  return list;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // geen I, O, 0, 1

export function newGroupCode(rand: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = rand(6);
  return [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

/** Maakt van wat iemand intypt een geldige code (of null). */
export function normalizeGroupCode(input: string): string | null {
  const c = input.toUpperCase().replace(/[\s-]/g, '');
  return /^[A-HJ-NP-Z2-9]{6}$/.test(c) ? c : null;
}
