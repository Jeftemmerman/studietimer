import { describe, expect, it } from 'vitest';
import {
  buildBoard,
  computeScore,
  newGroupCode,
  normalizeGroupCode,
  rankFor,
  weekStartKey,
  type MemberRow,
} from '../src/core/social';
import { at, brk, study } from './helpers';

describe('rangen', () => {
  it('begint als Starter met voortgang naar Leerling', () => {
    const r = rankFor(0);
    expect(r.name).toBe('Starter');
    expect(r.nextName).toBe('Leerling');
    expect(r.progress).toBe(0);
  });

  it('stijgt precies op de grens', () => {
    expect(rankFor(5 * 60 - 1).name).toBe('Starter');
    expect(rankFor(5 * 60).name).toBe('Leerling');
    expect(rankFor(20 * 60).name).toBe('Volhouder');
  });

  it('berekent de voortgang tussen twee rangen', () => {
    // Leerling (5 u) → Volhouder (20 u): 12,5 u = halfweg
    expect(rankFor(12.5 * 60).progress).toBeCloseTo(0.5);
  });

  it('heeft een hoogste rang zonder volgende', () => {
    const r = rankFor(10_000 * 60);
    expect(r.name).toBe('Examenkoning');
    expect(r.nextHours).toBeNull();
    expect(r.progress).toBe(1);
  });
});

describe('score', () => {
  it('telt enkel studietijd, en deze week apart', () => {
    const now = at(20); // donderdag 10 december 2026
    const sessions = [
      study(at(9, 0, 1), 50), // vorige week dinsdag
      study(at(9), 25),
      study(at(10), 25, { stoppedEarly: true, actualMin: 10 }),
      brk(at(9, 25), 'short', 5),
    ];
    const s = computeScore(sessions, now);
    expect(s.week_start).toBe('2026-12-07');
    expect(s.week_minutes).toBe(35);
    expect(s.week_blocks).toBe(1); // vroeg gestopt telt niet als blok
    expect(s.total_minutes).toBe(85);
    expect(s.streak).toBe(1);
  });

  it('weekstart is maandag, ook op zondag', () => {
    expect(weekStartKey(at(12, 0, 13))).toBe('2026-12-07');
    expect(weekStartKey(at(0, 0, 14))).toBe('2026-12-14');
  });
});

describe('leaderbord', () => {
  const row = (id: string, nickname: string, mins: number, week = '2026-12-07'): MemberRow => ({
    user_id: id,
    nickname,
    week_start: week,
    week_minutes: mins,
    week_blocks: Math.floor(mins / 25),
    total_minutes: mins * 10,
    streak: 2,
    updated_at: '',
  });

  it('sorteert op totale studietijd en markeert jezelf', () => {
    const b = buildBoard([row('a', 'An', 100), row('b', 'Bo', 300), row('c', 'Cas', 200)], 'c', at(20));
    expect(b.map((e) => e.nickname)).toEqual(['Bo', 'Cas', 'An']);
    expect(b.map((e) => e.place)).toEqual([1, 2, 3]);
    expect(b.find((e) => e.isMe)?.nickname).toBe('Cas');
  });

  it('totaal blijft na een nieuwe week, enkel "deze week" valt op 0', () => {
    const b = buildBoard([row('a', 'An', 100), row('b', 'Bo', 900, '2026-11-30')], null, at(20));
    expect(b[0].nickname).toBe('Bo'); // 9000 min totaal blijft tellen
    expect(b[0].totalMinutes).toBe(9000);
    expect(b[0].weekMinutes).toBe(0);
    expect(b[0].rank.name).toBe('Kenner'); // 150 u totaal
  });

  it('bij gelijk totaal beslist deze week', () => {
    const r1 = { ...row('a', 'An', 10), total_minutes: 500 };
    const r2 = { ...row('b', 'Bo', 40), total_minutes: 500 };
    const b = buildBoard([r1, r2], null, at(20));
    expect(b.map((e) => e.nickname)).toEqual(['Bo', 'An']);
    expect(b.map((e) => e.place)).toEqual([1, 1]);
  });

  it('geeft gelijke tijd een gedeelde plaats', () => {
    const b = buildBoard([row('a', 'An', 50), row('b', 'Bo', 50), row('c', 'Cas', 10)], null, at(20));
    expect(b.map((e) => e.place)).toEqual([1, 1, 3]);
  });
});

describe('groepscodes', () => {
  it('maakt codes van 6 tekens zonder verwarrende letters', () => {
    for (let i = 0; i < 200; i++) {
      const c = newGroupCode();
      expect(c).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
      expect(normalizeGroupCode(c)).toBe(c);
    }
  });

  it('aanvaardt kleine letters, spaties en streepjes', () => {
    expect(normalizeGroupCode(' abc-d23 ')).toBe('ABCD23');
    expect(normalizeGroupCode('ABC')).toBeNull();
    expect(normalizeGroupCode('ABCDE1')).toBeNull(); // 1 komt niet voor
  });
});
