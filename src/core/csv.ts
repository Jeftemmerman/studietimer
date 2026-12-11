import { formatDecimal, formatTime } from './format';
import { dayKey } from './stats';
import type { Session } from './types';

const HEADER = [
  'datum',
  'start',
  'einde',
  'type',
  'vak',
  'gepland_min',
  'werkelijk_min',
  'focus',
  'taak',
  'taak_gelukt',
  'vroeg_gestopt',
];

const TYPE_LABEL = { short: 'korte pauze', long: 'lange pauze', meal: 'maaltijdpauze' } as const;

/** Veilige CSV-cel: puntkomma's/aanhalingstekens escapen en formule-injectie in Excel voorkomen. */
function cell(value: string): string {
  let v = value;
  if (/^[=+\-@]/.test(v)) v = `'${v}`;
  if (/[";\r\n]/.test(v)) v = `"${v.replace(/"/g, '""')}"`;
  return v;
}

/**
 * CSV met puntkomma als scheidingsteken en decimale komma,
 * zodat Excel met Belgische instellingen het meteen goed opent.
 */
export function toCsv(sessions: Session[]): string {
  const rows = [...sessions]
    .sort((a, b) => a.start - b.start)
    .map((s) => {
      const isStudy = s.kind === 'study';
      return [
        dayKey(s.start),
        formatTime(s.start),
        formatTime(s.end),
        isStudy ? 'studie' : TYPE_LABEL[s.breakType],
        isStudy ? s.subject : '',
        String(s.plannedMin),
        formatDecimal(s.actualMs / 60000),
        isStudy && s.focus !== undefined ? String(s.focus) : '',
        isStudy ? (s.task ?? '') : '',
        isStudy && s.taskDone !== undefined ? (s.taskDone ? 'ja' : 'nee') : '',
        isStudy ? (s.stoppedEarly ? 'ja' : 'nee') : '',
      ]
        .map(cell)
        .join(';');
    });
  // BOM zodat Excel UTF-8 (é, ë, ...) juist toont
  return '﻿' + [HEADER.join(';'), ...rows].join('\r\n') + '\r\n';
}
