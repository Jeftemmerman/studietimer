import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { adviseBreak, adviseStudy, dayMessage, pickTip } from '../src/core/advice';
import { at, brk, study } from './helpers';

const afternoon = new Date(at(14));

describe('advies voor de studieduur', () => {
  it('zonder geschiedenis: standaard 25 min', () => {
    const a = adviseStudy([], afternoon);
    expect(a.minutes).toBe(25);
    expect(a.reason).toMatch(/standaardblok/i);
  });

  it('hoge focus (gem. >= 4 over de laatste 3) -> 5 min langer', () => {
    const s = [study(at(10), 25, { focus: 4 }), study(at(11), 25, { focus: 5 }), study(at(12), 25, { focus: 4 })];
    const a = adviseStudy(s, afternoon);
    expect(a.minutes).toBe(30);
    expect(a.reason).toBe('Je laatste 3 sessies had je een hoge focus.');
  });

  it('gaat nooit boven het maximum (50 min)', () => {
    const s = [study(at(9), 50, { focus: 5 }), study(at(10), 50, { focus: 5 }), study(at(11), 50, { focus: 5 })];
    const a = adviseStudy(s, afternoon);
    expect(a.minutes).toBe(50);
    expect(a.reason).toMatch(/maximum/);
  });

  it('kijkt alleen naar de laatste 3 beoordeelde blokken', () => {
    const s = [
      study(at(8), 25, { focus: 1 }),
      study(at(10), 25, { focus: 4 }),
      study(at(11), 25, { focus: 4 }),
      study(at(12), 25, { focus: 4 }),
    ];
    expect(adviseStudy(s, afternoon).minutes).toBe(30);
  });

  it('met maar 2 beoordelingen: geen verlenging', () => {
    const s = [study(at(11), 25, { focus: 5 }), study(at(12), 25, { focus: 5 })];
    const a = adviseStudy(s, afternoon);
    expect(a.minutes).toBe(25);
    expect(a.reason).toMatch(/even lang/i);
  });

  it('lage focus in het vorige blok -> 5 min korter', () => {
    const s = [study(at(10), 30, { focus: 5 }), study(at(11), 30, { focus: 5 }), study(at(12), 30, { focus: 2 })];
    const a = adviseStudy(s, afternoon);
    expect(a.minutes).toBe(25);
    expect(a.reason).toMatch(/focus was laag/);
  });

  it('vroeg gestopt -> 5 min korter', () => {
    const s = [study(at(12), 25, { stoppedEarly: true, actualMin: 10 })];
    const a = adviseStudy(s, afternoon);
    expect(a.minutes).toBe(20);
    expect(a.reason).toMatch(/vroeg/);
  });

  it('gaat nooit onder het minimum (15 min)', () => {
    const a = adviseStudy([study(at(12), 15, { focus: 1 })], afternoon);
    expect(a.minutes).toBe(15);
    expect(a.reason).toMatch(/Korter dan 15 min/);
  });

  it('na 22u: kortere blokken', () => {
    const s = [study(at(19), 30, { focus: 5 }), study(at(20), 30, { focus: 5 }), study(at(21), 30, { focus: 5 })];
    const a = adviseStudy(s, new Date(at(22, 30)));
    expect(a.minutes).toBe(CONFIG.study.lateMaxMin);
    expect(a.reason).toMatch(/na 22u/);
  });

  it('ook na middernacht geldt het als laat', () => {
    const a = adviseStudy([study(at(23), 30)], new Date(at(1, 0, 11)));
    expect(a.minutes).toBe(CONFIG.study.lateMaxMin);
  });

  it('laat maar al kort genoeg: geen extra uitleg', () => {
    const a = adviseStudy([study(at(21), 15)], new Date(at(23)));
    expect(a.minutes).toBe(15);
    expect(a.reason).not.toMatch(/22u/);
  });
});

describe('advies voor de pauze', () => {
  it('korte pauze van 5 min na een blok van 25 min', () => {
    const a = adviseBreak([study(at(13, 30), 25)], afternoon);
    expect(a).toMatchObject({ type: 'short', minutes: 5 });
    expect(a.reason).toMatch(/25 min/);
    expect(a.dayMessage).toBeUndefined();
  });

  it('± 1 min pauze per 5 min studie', () => {
    expect(adviseBreak([study(at(13), 35)], afternoon).minutes).toBe(7);
    expect(adviseBreak([study(at(13), 50)], afternoon).minutes).toBe(10);
    expect(adviseBreak([study(at(13), 15)], afternoon).minutes).toBe(3);
  });

  it('korte pauze heeft een ondergrens', () => {
    const a = adviseBreak([study(at(13), 25, { actualMin: 5, stoppedEarly: true })], afternoon);
    expect(a.minutes).toBe(CONFIG.breaks.shortMinMin);
  });

  it('lange pauze (15 min) na 4 blokken', () => {
    const s = [study(at(9), 25), study(at(9, 30), 25), study(at(10), 25), study(at(10, 30), 25)];
    const a = adviseBreak(s, new Date(at(11)));
    expect(a).toMatchObject({ type: 'long', minutes: 15 });
  });

  it('lange pauze wordt langer na een lang blok, max 25', () => {
    const s = [study(at(9), 25), study(at(9, 30), 25), study(at(10), 25), study(at(10, 30), 45)];
    expect(adviseBreak(s, new Date(at(11, 30))).minutes).toBe(19); // 15 + (45-25)/5
    const veryLong = [study(at(9), 15), study(at(9, 30), 15), study(at(10), 15), study(at(10, 30), 90)];
    expect(adviseBreak(veryLong, new Date(at(12, 30))).minutes).toBe(CONFIG.breaks.longMaxMin);
  });

  it('na een lange pauze begint de teller opnieuw', () => {
    const s = [
      study(at(9), 25),
      study(at(9, 30), 25),
      study(at(10), 25),
      study(at(10, 30), 25),
      brk(at(11), 'long', 15),
      study(at(11, 30), 25),
    ];
    expect(adviseBreak(s, new Date(at(12))).type).toBe('short');
  });

  it('vroeg gestopte blokken tellen niet mee voor de lange pauze', () => {
    const s = [
      study(at(9), 25),
      study(at(9, 30), 25),
      study(at(10), 25),
      study(at(10, 30), 25, { stoppedEarly: true, actualMin: 8 }),
    ];
    expect(adviseBreak(s, new Date(at(11))).type).toBe('short');
  });

  it('blokken van gisteren tellen niet mee', () => {
    const s = [study(at(20, 0, 9), 25), study(at(21, 0, 9), 25), study(at(22, 0, 9), 25), study(at(9), 25)];
    expect(adviseBreak(s, new Date(at(9, 30))).type).toBe('short');
  });

  it('na 3 uur studie: maaltijd voorstellen', () => {
    const s = [study(at(8), 50), study(at(9), 50), study(at(10), 50), study(at(11), 50)];
    const a = adviseBreak(s, afternoon);
    expect(a).toMatchObject({ type: 'meal', minutes: CONFIG.breaks.mealMin });
    expect(a.reason).toMatch(/3 uur/);
  });

  it('maaltijd maar één keer per dag', () => {
    const s = [
      study(at(8), 50),
      study(at(9), 50),
      study(at(10), 50),
      study(at(11), 50),
      brk(at(11, 55), 'meal', 30),
      study(at(13), 25),
    ];
    expect(adviseBreak(s, afternoon).type).toBe('short');
  });

  it('na 6 uur: vriendelijk voorstellen om te stoppen', () => {
    const s = Array.from({ length: 8 }, (_, i) => study(at(5 + i), 50));
    const a = adviseBreak(s, afternoon);
    expect(a.dayMessage).toMatch(/stoppen/);
    expect(dayMessage(s, afternoon.getTime())).toMatch(/6 uur/);
    expect(dayMessage(s.slice(0, 2), afternoon.getTime())).toBeNull();
  });
});

describe('pauzetips', () => {
  it('heeft minstens 30 tips in alle categorieën', () => {
    expect(CONFIG.tips.length).toBeGreaterThanOrEqual(30);
    const cats = new Set(CONFIG.tips.map((t) => t.cat));
    expect([...cats].sort()).toEqual(['adem', 'beweging', 'lucht', 'ogen', 'voeding']);
    expect(new Set(CONFIG.tips.map((t) => t.id)).size).toBe(CONFIG.tips.length);
  });

  it('geeft nooit twee keer na elkaar dezelfde tip', () => {
    let last: string | null = null;
    for (let i = 0; i < 300; i++) {
      const tip = pickTip(CONFIG.tips, last);
      expect(tip.id).not.toBe(last);
      last = tip.id;
    }
  });

  it('kan deterministisch getest worden', () => {
    expect(pickTip(CONFIG.tips, CONFIG.tips[0].id, () => 0).id).toBe(CONFIG.tips[1].id);
    expect(pickTip(CONFIG.tips, null, () => 0.999999).id).toBe(CONFIG.tips.at(-1)!.id);
  });
});
