/** Simpele SVG-grafiekjes, zonder chart-library. */
import { formatDecimal } from '../core/format';
import type { DayBar } from '../core/stats';
import { esc } from './esc';

function shortDur(ms: number): string {
  const min = Math.round(ms / 60000);
  return min < 60 ? `${min}m` : `${formatDecimal(min / 60)}u`;
}

/** Staafjes per dag van de week. */
export function weekChart(bars: DayBar[]): string {
  const W = 280;
  const H = 128;
  const top = 18;
  const bottom = 22;
  const gap = 10;
  const bw = (W - gap * (bars.length + 1)) / bars.length;
  const max = Math.max(3_600_000, ...bars.map((b) => b.ms)); // schaal minstens 1 uur
  const inner = H - top - bottom;

  const parts = bars.map((b, i) => {
    const x = gap + i * (bw + gap);
    const cx = (x + bw / 2).toFixed(1);
    const h = b.ms > 0 ? Math.max(3, (inner * b.ms) / max) : 3;
    const y = H - bottom - h;
    const cls = b.ms === 0 ? 'bar empty' : b.isToday ? 'bar today' : 'bar';
    const val = b.ms > 0 ? `<text x="${cx}" y="${(y - 5).toFixed(1)}" class="bar-val">${shortDur(b.ms)}</text>` : '';
    return (
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4" class="${cls}"><title>${b.label}: ${shortDur(b.ms)}</title></rect>` +
      val +
      `<text x="${cx}" y="${H - 6}" class="bar-lbl${b.isToday ? ' today' : ''}">${b.label}</text>`
    );
  });

  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Studietijd per dag deze week">${parts.join('')}</svg>`;
}

/** Horizontale staven: tijd per vak. */
export function subjectChart(items: { subject: string; ms: number }[]): string {
  if (!items.length) return '<p class="muted small">Nog geen studietijd in deze periode.</p>';
  const W = 280;
  const row = 26;
  const labelW = 92;
  const valueW = 48;
  const barMax = W - labelW - valueW - 8;
  const max = Math.max(...items.map((i) => i.ms));
  const H = items.length * row;

  const rows = items.map((it, i) => {
    const y = i * row;
    const w = Math.max(3, (barMax * it.ms) / max);
    const name = it.subject.length > 13 ? it.subject.slice(0, 12) + '…' : it.subject;
    const opacity = Math.max(0.35, 1 - i * 0.12).toFixed(2);
    return (
      `<text x="0" y="${y + 17}" class="hbar-lbl">${esc(name)}<title>${esc(it.subject)}</title></text>` +
      `<rect x="${labelW}" y="${y + 6}" width="${w.toFixed(1)}" height="14" rx="4" class="bar" fill-opacity="${opacity}"/>` +
      `<text x="${W}" y="${y + 17}" class="hbar-val">${shortDur(it.ms)}</text>`
    );
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Studietijd per vak">${rows.join('')}</svg>`;
}
