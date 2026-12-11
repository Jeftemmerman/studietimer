import { describe, expect, it } from 'vitest';
import { toCsv } from '../src/core/csv';
import { goalProgress, streak, summarize, todaySummary, weekBars } from '../src/core/stats';
import { MIN, at, brk, study } from './helpers';

const now = at(15);

describe('statistieken', () => {
  it('vat vandaag samen per vak', () => {
    const s = [
      study(at(9), 25, { subject: 'Chemie', focus: 4, task: 'H3', taskDone: true }),
      study(at(10), 25, { subject: 'Anatomie', focus: 3, task: 'Spieren' }),
      study(at(11), 25, { subject: 'Chemie', stoppedEarly: true, actualMin: 10 }),
      brk(at(9, 25), 'short', 5),
      study(at(11, 0, 9), 25), // gisteren
    ];
    const t = todaySummary(s, now);
    expect(t.studyMs).toBe(60 * MIN);
    expect(t.blocks).toBe(2);
    expect(t.avgFocus).toBe(3.5);
    expect(t.perSubject).toEqual([
      { subject: 'Chemie', ms: 35 * MIN },
      { subject: 'Anatomie', ms: 25 * MIN },
    ]);
    expect(t.tasksTotal).toBe(2);
    expect(t.tasksDone).toBe(1);
  });

  it('zonder beoordelingen is de gemiddelde focus null', () => {
    expect(summarize([study(at(9), 25)], 0, Infinity).avgFocus).toBeNull();
  });

  it('weekgrafiek loopt van maandag tot zondag', () => {
    // 10/12/2026 is een donderdag -> maandag = 7/12
    const s = [study(at(9, 0, 7), 30), study(at(9, 0, 6), 40), study(at(9), 20)];
    const bars = weekBars(s, now);
    expect(bars.map((b) => b.label)).toEqual(['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo']);
    expect(bars[0].ms).toBe(30 * MIN);
    expect(bars[3]).toMatchObject({ isToday: true, ms: 20 * MIN });
    expect(bars.reduce((a, b) => a + b.ms, 0)).toBe(50 * MIN); // zondag 6/12 telt niet mee
  });

  it('streak: dagen na elkaar', () => {
    expect(streak([], now)).toBe(0);
    expect(streak([study(at(9), 25), study(at(9, 0, 9), 25), study(at(9, 0, 8), 25)], now)).toBe(3);
    expect(streak([study(at(9), 25), study(at(9, 0, 8), 25)], now)).toBe(1);
  });

  it('streak: vandaag nog niet gestudeerd = reeks vanaf gisteren', () => {
    expect(streak([study(at(9, 0, 9), 25), study(at(9, 0, 8), 25)], now)).toBe(2);
    expect(streak([study(at(9, 0, 8), 25)], now)).toBe(0);
  });

  it('dagdoel in blokken en in uren', () => {
    const t = todaySummary([study(at(9), 45), study(at(10), 45)], now);
    expect(goalProgress({ type: 'blocks', value: 8 }, t)).toEqual({ ratio: 0.25, label: '2 / 8 blokken' });
    expect(goalProgress({ type: 'hours', value: 3 }, t)).toEqual({ ratio: 0.5, label: '1,5 / 3 u' });
    expect(goalProgress({ type: 'blocks', value: 1 }, t).ratio).toBe(1);
  });
});

describe('CSV-export', () => {
  it('heeft een BOM, een kop en puntkomma-gescheiden rijen', () => {
    const csv = toCsv([
      study(at(10), 25, { focus: 4, task: 'H1; oefeningen', taskDone: true }),
      brk(at(9, 30), 'long', 15),
    ]);
    const lines = csv.replace('﻿', '').trim().split('\r\n');
    expect(csv.startsWith('﻿')).toBe(true);
    expect(lines[0]).toBe(
      'datum;start;einde;type;vak;gepland_min;werkelijk_min;focus;taak;taak_gelukt;vroeg_gestopt',
    );
    expect(lines[1]).toBe('2026-12-10;09:30;09:45;lange pauze;;15;15,0;;;;');
    expect(lines[2]).toBe('2026-12-10;10:00;10:25;studie;Anatomie;25;25,0;4;"H1; oefeningen";ja;nee');
  });

  it('beschermt tegen formules in Excel', () => {
    const csv = toCsv([study(at(10), 25, { task: '=SOM(A1)' })]);
    expect(csv).toContain(";'=SOM(A1);");
  });
});
