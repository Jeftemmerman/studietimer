/**
 * Alle schermen als HTML-templates. renderExpanded()/renderCompact() bouwen het scherm opnieuw op
 * bij een actie (zeldzaam); updateLive() past elke seconde enkel de klok,
 * de ring en de pauze-lock aan.
 */
import { CONFIG } from '../config';
import { adviseStudy, BREAK_LABELS, dayMessage, tipById } from '../core/advice';
import { formatClock, formatDecimal, formatDuration } from '../core/format';
import {
  addDays,
  goalProgress,
  startOfDay,
  startOfWeek,
  streak,
  summarize,
  todaySummary,
  weekBars,
  type Summary,
} from '../core/stats';
import * as T from '../core/timer';
import type { StudySession } from '../core/types';
import { computeScore, rankFor, type BoardEntry } from '../core/social';
import { notifyPermission } from '../services/notify';
import { isOnlineConfigured } from '../services/online';
import type { AppData } from '../state';
import { subjectChart, weekChart } from './charts';
import { esc } from './esc';
import { icon } from './icons';

export type Tab = 'timer' | 'stats' | 'friends' | 'settings';

export interface UiState {
  tab: Tab;
  /** Leaderbord zoals laatst opgehaald (null = nog niet) */
  board: BoardEntry[] | null;
  boardFetchedAt: number | null;
  onlineBusy: boolean;
  onlineError: string;
  statsRange: 'week' | 'all';
  message: string;
  breathingSince: number | null;
  /** Pauze (phaseStartedAt) waarvan het advies in het zwevende venster al weggeklikt is */
  floatAdviceSeenFor: number | null;
}

const R = 45;
const CIRC = 2 * Math.PI * R;

/* ---------- hulpfuncties ---------- */

export function idleMinutes(d: AppData, now: number): number {
  return d.customMin ?? adviseStudy(d.sessions, new Date(now)).minutes;
}

export function lockSecondsLeft(d: AppData, now: number): number {
  const t = d.timer;
  if (!d.settings.breakLock || t.phase !== 'break') return 0;
  return Math.max(0, Math.ceil(CONFIG.breaks.lockSeconds - T.elapsedMs(t, now) / 1000));
}

function phaseLabel(d: AppData): string {
  const t = d.timer;
  const paused = T.isPaused(t) ? ' · gepauzeerd' : '';
  if (t.phase === 'study') return `${d.subject || 'Studeren'}${paused}`;
  if (t.phase === 'break') return `${BREAK_LABELS[t.breakType ?? 'short']}${paused}`;
  return 'Klaar om te starten';
}

const ring = (id = 'ring') =>
  `<svg class="ring" viewBox="0 0 100 100" aria-hidden="true">` +
  `<circle class="ring-bg" cx="50" cy="50" r="${R}"/>` +
  `<circle class="ring-fg" id="${id}" cx="50" cy="50" r="${R}" stroke-dasharray="${CIRC.toFixed(2)}" stroke-dashoffset="${CIRC.toFixed(2)}"/>` +
  `</svg>`;

/* ---------- compact ---------- */

/**
 * Inhoud van het zwevende venster: enkel de tijd en een dunne ring.
 * Net na een blok toont het eerst het pauze-advies (hoe lang + wat), tot je op OK klikt.
 */
export function renderCompact(d: AppData, ui: UiState): string {
  const running = T.isRunning(d.timer);
  const info = d.breakInfo;
  if (d.timer.phase === 'break' && info && ui.floatAdviceSeenFor !== d.timer.phaseStartedAt) {
    const tip = tipById(info.tipId);
    return `
  <div class="float-advice pop">
    <div class="fa-head"><span>Pauze-advies</span><span class="fa-time" id="time"></span></div>
    <div class="fa-len">${BREAK_LABELS[info.advice.type]} · ${info.advice.minutes} min</div>
    <div class="fa-what"><span class="tip-cat cat-${tip.cat}">${CONFIG.tipCategoryLabels[tip.cat]}</span>
      <p>${esc(tip.text)}</p></div>
    <button class="btn primary fa-ok" data-action="dismiss-float-advice">OK</button>
  </div>`;
  }
  return `
  <div class="compact">
    <div class="compact-ring">${ring()}<div class="compact-time" id="time"></div></div>
    <div class="compact-btns">
      <button class="mini-btn" data-action="start-pause" title="Start / pauze (spatie)">${icon(running ? 'pause' : 'play')}</button>
      <button class="mini-btn" data-action="toggle-mode" title="Zwevend venster sluiten (C)">${icon('expand')}</button>
    </div>
  </div>`;
}

/* ---------- uitgebreid ---------- */

/** Het hoofdvenster. floating = het zwevende venster is open. */
export function renderExpanded(d: AppData, now: number, ui: UiState, floating: boolean): string {
  const tab = (id: string, label: string) =>
    `<button class="tab${ui.tab === id ? ' on' : ''}" data-action="tab" data-tab="${id}" role="tab" aria-selected="${ui.tab === id}">${label}</button>`;
  const body =
    ui.tab === 'stats'
      ? statsTab(d, now, ui)
      : ui.tab === 'friends'
        ? friendsTab(d, now, ui)
        : ui.tab === 'settings'
          ? settingsTab(d, ui)
          : timerTab(d, now, ui);
  const floatBtn = floating
    ? `<button class="btn soft small-btn" data-action="toggle-mode" title="Zwevend venster sluiten (C)">${icon('expand')}<span>Sluiten</span></button>`
    : `<button class="btn soft small-btn" data-action="toggle-mode" title="Klein venster dat altijd bovenaan blijft (C)">${icon('compact')}<span>Zwevend</span></button>`;
  return `
  <div class="shell">
    <header class="titlebar">
      <span class="brand">Studietimer</span>
      <span class="spacer"></span>
      ${floatBtn}
    </header>
    <nav class="tabs" role="tablist">${tab('timer', 'Timer')}${tab('stats', 'Statistieken')}${tab('friends', 'Vrienden')}${tab('settings', 'Instellingen')}</nav>
    <main class="content">${body}</main>
  </div>`;
}

function timerTab(d: AppData, now: number, ui: UiState): string {
  const t = d.timer;
  const parts: string[] = [];
  // Pauze-advies bovenaan: het eerste wat je ziet als de timer afloopt
  if (t.phase === 'break') parts.push(breakCard(d, now, ui));
  if (d.pendingRatingId) parts.push(ratingCard(d));

  parts.push(`
    <div class="ring-wrap">${ring()}
      <div class="ring-center">
        <div class="time" id="time"></div>
        <div class="phase-label">${esc(phaseLabel(d))}</div>
      </div>
    </div>`);
  parts.push(controls(d));

  if (t.phase === 'idle') parts.push(setupCard(d, now));
  else if (t.phase === 'study' && d.task)
    parts.push(`<div class="card task-now"><span class="muted">Dit blok:</span> ${esc(d.task)}</div>`);
  else if (t.phase === 'break') {
    const left = lockSecondsLeft(d, now);
    parts.push(
      `<button class="btn primary wide" id="continue" data-action="continue"${left > 0 ? ' disabled' : ''}>Verder studeren</button>`,
    );
  }

  const msg = t.phase === 'break' ? null : dayMessage(d.sessions, now);
  if (msg) parts.push(`<div class="card notice">${esc(msg)}</div>`);

  parts.push(goalBar(d, todaySummary(d.sessions, now)));
  return parts.join('');
}

function controls(d: AppData): string {
  const t = d.timer;
  if (t.phase === 'idle') {
    return `<div class="controls"><button class="btn primary big" data-action="start-pause" title="Spatie">${icon('play')}<span>Start</span></button></div>`;
  }
  const running = T.isRunning(t);
  return `
    <div class="controls">
      <button class="btn primary" data-action="start-pause" title="Spatie">${icon(running ? 'pause' : 'play')}<span>${running ? 'Pauze' : 'Hervat'}</span></button>
      <button class="btn" data-action="skip" title="Overslaan">${icon('skip')}<span>Overslaan</span></button>
      <button class="btn ghost" data-action="stop" title="Stoppen (Esc)">${icon('stop')}<span>Stop</span></button>
    </div>`;
}

function setupCard(d: AppData, now: number): string {
  const adv = adviseStudy(d.sessions, new Date(now));
  const minutes = d.customMin ?? adv.minutes;
  const subjects = d.settings.subjects.length ? [...d.settings.subjects] : ['Algemeen'];
  if (d.subject && !subjects.includes(d.subject)) subjects.unshift(d.subject);
  const opts = subjects
    .map((s) => `<option value="${esc(s)}"${s === d.subject ? ' selected' : ''}>${esc(s)}</option>`)
    .join('');
  const useAdvice =
    d.customMin !== null && d.customMin !== adv.minutes
      ? ` <button class="link" data-action="use-advice">Advies gebruiken</button>`
      : '';
  const m = CONFIG.manual;
  return `
    <div class="card setup">
      <p class="advice"><strong>Advies: ${adv.minutes} min.</strong> ${esc(adv.reason)}${useAdvice}</p>
      <label class="field"><span>Vak</span><select id="subject">${opts}</select></label>
      <div class="field"><span>Duur</span>
        <div class="stepper">
          <button class="icon-btn" data-action="min-dec" title="${m.stepMin} min korter">−</button>
          <input id="minutes" type="number" inputmode="numeric" min="${m.minMin}" max="${m.maxMin}" value="${minutes}" aria-label="Duur in minuten">
          <span class="unit">min</span>
          <button class="icon-btn" data-action="min-inc" title="${m.stepMin} min langer">+</button>
        </div>
      </div>
      <label class="field"><span>Taak</span><input id="task" type="text" maxlength="120" placeholder="Wat wil ik dit blok afwerken?" value="${esc(d.task)}"></label>
    </div>`;
}

function ratingCard(d: AppData): string {
  const s = d.sessions.find((x) => x.id === d.pendingRatingId) as StudySession | undefined;
  if (!s) return '';
  const btns = [1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<button class="rate${s.focus === n ? ' on' : ''}" data-action="rate" data-value="${n}" aria-label="Focus ${n}">${n}</button>`,
    )
    .join('');
  const task = s.task
    ? `<div class="task-check"><span>Gelukt: <em>${esc(s.task)}</em>?</span>
         <button class="chip${s.taskDone === true ? ' on' : ''}" data-action="task-done" data-value="1">Ja</button>
         <button class="chip${s.taskDone === false ? ' on' : ''}" data-action="task-done" data-value="0">Nee</button>
       </div>`
    : '';
  return `
    <div class="card rating pop">
      <div class="card-head"><span class="title">Hoe was je focus?</span>
        <button class="icon-btn" data-action="dismiss-rating" title="Overslaan">${icon('close')}</button></div>
      <div class="rating-btns">${btns}</div>
      <div class="rating-scale"><span>afgeleid</span><span>top</span></div>
      ${task}
    </div>`;
}

function breakCard(d: AppData, now: number, ui: UiState): string {
  const info = d.breakInfo;
  if (!info) return '';
  const tip = tipById(info.tipId);
  const showBreath = ui.breathingSince !== null;
  const breath = showBreath
    ? breathingBox(now - (ui.breathingSince ?? now))
    : `<button class="btn soft wide" data-action="breathe">Start box breathing (1 min)</button>`;
  return `
    <div class="card break-card pop">
      <div class="card-head"><span class="title">Pauze-advies</span></div>
      ${info.advice.dayMessage ? `<p class="notice-inline">${esc(info.advice.dayMessage)}</p>` : ''}
      <div class="advice-row">
        <span class="advice-key">Hoe lang</span>
        <div><strong>${BREAK_LABELS[info.advice.type]} van ${info.advice.minutes} min</strong>
          <div class="muted small">${esc(info.advice.reason)}</div></div>
      </div>
      <div class="advice-row">
        <span class="advice-key">Wat</span>
        <div class="tip">
          <span class="tip-cat cat-${tip.cat}">${CONFIG.tipCategoryLabels[tip.cat]}</span>
          <p>${esc(tip.text)}</p>
          <button class="link" data-action="new-tip">Andere tip</button>
        </div>
      </div>
      ${tip.cat === 'adem' || showBreath ? breath : `<button class="link" data-action="breathe">Liever een ademhalingsoefening?</button>`}
    </div>`;
}

function breathingBox(elapsedMs: number): string {
  return `
    <div class="breath">
      <div class="breath-box" style="--delay:-${(elapsedMs / 1000).toFixed(2)}s">
        <div class="breath-fill"></div><div class="breath-dot"></div>
      </div>
      <div class="breath-info"><div class="breath-label" id="breath-label">Adem in</div>
      <div class="muted small" id="breath-round"></div>
      <button class="link" data-action="breathe-stop">Stoppen</button></div>
    </div>`;
}

function goalBar(d: AppData, today: Summary): string {
  const g = goalProgress(d.settings.goal, today);
  return `
    <div class="goal${g.ratio >= 1 ? ' done' : ''}">
      <div class="goal-head"><span>Dagdoel</span><span>${g.ratio >= 1 ? 'Gehaald! ' : ''}${g.label}</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${(g.ratio * 100).toFixed(1)}%"></div></div>
    </div>`;
}

/* ---------- statistieken ---------- */

function tile(label: string, value: string, sub: string): string {
  return `<div class="tile"><div class="tile-label">${label}</div><div class="tile-value">${value}</div><div class="tile-sub">${sub}</div></div>`;
}

function statsTab(d: AppData, now: number, ui: UiState): string {
  const sod = startOfDay(now);
  const today = summarize(d.sessions, sod, addDays(sod, 1));
  const sow = startOfWeek(now);
  const week = summarize(d.sessions, sow, addDays(sow, 7));
  const range = ui.statsRange === 'week' ? week : summarize(d.sessions, 0, Infinity);
  const st = streak(d.sessions, now);
  const seg = (v: string, label: string) =>
    `<button class="${ui.statsRange === v ? 'on' : ''}" data-action="stats-range" data-value="${v}">${label}</button>`;
  const blocks = (n: number) => `${n} ${n === 1 ? 'blok' : 'blokken'}`;

  return `
    <section class="tiles">
      ${tile('Vandaag', formatDuration(today.studyMs), blocks(today.blocks))}
      ${tile('Deze week', formatDuration(week.studyMs), blocks(week.blocks))}
      ${tile('Gem. focus', week.avgFocus !== null ? formatDecimal(week.avgFocus) : '–', 'deze week (1–5)')}
      ${tile('Reeks', `${st} ${st === 1 ? 'dag' : 'dagen'}`, 'na elkaar gestudeerd')}
    </section>
    <section class="card"><h3>Deze week</h3>${weekChart(weekBars(d.sessions, now))}</section>
    <section class="card">
      <div class="card-head"><h3>Per vak</h3><div class="seg">${seg('week', 'Week')}${seg('all', 'Totaal')}</div></div>
      ${subjectChart(range.perSubject)}
      ${range.avgFocus !== null ? `<p class="muted small">Gemiddelde focus: ${formatDecimal(range.avgFocus)}</p>` : ''}
      ${range.tasksTotal ? `<p class="muted small">Taken afgewerkt: ${range.tasksDone} / ${range.tasksTotal}</p>` : ''}
    </section>
    <button class="btn wide" data-action="export">Exporteer geschiedenis naar CSV</button>
    ${ui.message ? `<p class="message">${esc(ui.message)}</p>` : ''}`;
}

/* ---------- vrienden ---------- */

function rankCard(d: AppData, now: number): string {
  const score = computeScore(d.sessions, now);
  const r = rankFor(score.total_minutes);
  const hours = score.total_minutes / 60;
  const next =
    r.nextHours !== null
      ? `Nog ${formatDuration((r.nextHours - hours) * 3_600_000)} tot <strong>${r.nextName}</strong>`
      : 'Hoogste rang bereikt!';
  return `
    <section class="card rank-card">
      <div class="rank-head">
        <span class="rank-badge r${r.index}">${r.index + 1}</span>
        <div><div class="muted small">Jouw rang</div><div class="rank-name">${r.name}</div></div>
        <div class="rank-total"><div class="muted small">Totaal</div>${formatDuration(score.total_minutes * 60000)}</div>
      </div>
      <div class="bar-track"><div class="bar-fill" style="width:${(r.progress * 100).toFixed(1)}%"></div></div>
      <p class="muted small">${next}</p>
    </section>`;
}

function boardList(ui: UiState): string {
  if (!ui.board) return `<p class="muted small">${ui.onlineBusy ? 'Laden…' : 'Nog niet geladen.'}</p>`;
  if (!ui.board.length) return '<p class="muted small">Nog niemand in deze groep.</p>';
  const rows = ui.board
    .map(
      (e) => `
      <li class="lb-row${e.isMe ? ' me' : ''}">
        <span class="lb-place p${e.place}">${e.place}</span>
        <div class="lb-who"><div class="lb-name">${esc(e.nickname)}${e.isMe ? ' <span class="muted">(jij)</span>' : ''}</div>
          <div class="muted small">${e.rank.name} · reeks ${e.streak} ${e.streak === 1 ? 'dag' : 'dagen'}</div></div>
        <div class="lb-score"><strong>${formatDuration(e.weekMinutes * 60000)}</strong>
          <div class="muted small">${e.weekBlocks} ${e.weekBlocks === 1 ? 'blok' : 'blokken'}</div></div>
      </li>`,
    )
    .join('');
  return `<ol class="leaderboard">${rows}</ol>`;
}

function friendsTab(d: AppData, now: number, ui: UiState): string {
  const parts = [rankCard(d, now)];
  const o = d.online;
  const max = CONFIG.online;
  const err = ui.onlineError ? `<p class="message error">${esc(ui.onlineError)}</p>` : '';

  if (!isOnlineConfigured()) {
    parts.push(`
      <section class="card"><h3>Leaderbord met vrienden</h3>
        <p class="muted small">Het online leaderbord is nog niet gekoppeld aan een server. Zie de README,
        "Online leaderbord instellen" (gratis Supabase-project). Je rang hierboven werkt altijd, ook offline.</p>
      </section>`);
    return parts.join('');
  }

  if (o.group) {
    const fetched = ui.boardFetchedAt
      ? `bijgewerkt om ${new Date(ui.boardFetchedAt).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })}`
      : '';
    parts.push(`
      <section class="card">
        <div class="card-head"><h3>${esc(o.group.name)}</h3>
          <button class="btn soft small-btn" data-action="board-refresh"${ui.onlineBusy ? ' disabled' : ''}>${ui.onlineBusy ? 'Bezig…' : 'Vernieuwen'}</button></div>
        <p class="muted small">Deze week (sinds maandag) · ${fetched}</p>
        ${boardList(ui)}
      </section>
      <section class="card"><h3>Vrienden uitnodigen</h3>
        <p class="small">Groepscode: <strong class="code">${esc(o.group.code)}</strong></p>
        <div class="row wrap">
          <button class="btn" data-action="copy-invite">Uitnodiging kopiëren</button>
          <button class="link danger" data-action="leave-group">Groep verlaten</button>
        </div>
        <p class="muted small">Je speelt als <strong>${esc(o.nickname)}</strong>.</p>
      </section>`);
  } else {
    const busy = ui.onlineBusy ? ' disabled' : '';
    parts.push(`
      <section class="card"><h3>Leaderbord met vrienden</h3>
        <label class="field"><span>Bijnaam</span>
          <input id="nickname" type="text" maxlength="${max.maxNicknameLength}" placeholder="Hoe zien vrienden je?" value="${esc(o.nickname)}" autocomplete="nickname"></label>
        <form class="row" data-form="join-group">
          <input id="join-code" maxlength="8" placeholder="Code van een vriend" autocomplete="off" aria-label="Groepscode" class="code-input">
          <button class="btn primary" type="submit"${busy}>Meedoen</button>
        </form>
        <form class="row" data-form="create-group">
          <input id="group-name" maxlength="${max.maxGroupNameLength}" placeholder="Naam nieuwe groep, bv. Kot 3" autocomplete="off" aria-label="Groepsnaam">
          <button class="btn" type="submit"${busy}>Groep maken</button>
        </form>
        <p class="muted small">Online komen enkel je bijnaam, je studietijd en blokken van deze week, je totale studietijd en je reeks.
        Geen vakken, taken of e-mailadres. Alleen leden van je groep zien het.</p>
      </section>`);
  }
  parts.push(err);
  return parts.join('');
}

/* ---------- instellingen ---------- */

function settingsTab(d: AppData, ui: UiState): string {
  const s = d.settings;
  const subjects = s.subjects
    .map(
      (name, i) =>
        `<li><span>${esc(name)}</span><button class="icon-btn" data-action="remove-subject" data-index="${i}" title="${esc(name)} verwijderen">${icon('close')}</button></li>`,
    )
    .join('');
  const themeBtn = (v: string, label: string) =>
    `<button class="${s.theme === v ? 'on' : ''}" data-action="theme" data-value="${v}">${label}</button>`;
  const swatches = Object.entries(CONFIG.accents)
    .map(
      ([name, color]) =>
        `<button class="swatch${s.accent === name ? ' on' : ''}" style="--c:${color}" data-action="accent" data-value="${name}" title="${name}" aria-label="Accentkleur ${name}"></button>`,
    )
    .join('');

  return `
    <section class="card"><h3>Vakken</h3>
      <ul class="subjects">${subjects || '<li class="muted">Nog geen vakken</li>'}</ul>
      <form class="row" data-form="add-subject">
        <input id="new-subject" maxlength="40" placeholder="Nieuw vak, bv. Biochemie" autocomplete="off">
        <button class="btn" type="submit">Toevoegen</button>
      </form>
    </section>
    <section class="card"><h3>Dagdoel</h3>
      <div class="row">
        <input id="goal-value" type="number" min="1" max="24" value="${s.goal.value}" aria-label="Dagdoel">
        <select id="goal-type" aria-label="Eenheid">
          <option value="blocks"${s.goal.type === 'blocks' ? ' selected' : ''}>blokken</option>
          <option value="hours"${s.goal.type === 'hours' ? ' selected' : ''}>uren</option>
        </select>
      </div>
    </section>
    <section class="card"><h3>Melding & geluid</h3>
      ${notifyRow()}
      <label class="field"><span>Volume</span><input id="volume" type="range" min="0" max="100" value="${Math.round(s.volume * 100)}"></label>
      <label class="check"><input type="checkbox" id="silent"${s.silent ? ' checked' : ''}> Stille modus (geen geluid)</label>
      <button class="link" data-action="test-sound">Geluid testen</button>
    </section>
    <section class="card"><h3>Pauze</h3>
      <label class="check"><input type="checkbox" id="break-lock"${s.breakLock ? ' checked' : ''}> Pauze-lock: "Verder studeren" is de eerste ${CONFIG.breaks.lockSeconds} s grijs</label>
    </section>
    <section class="card"><h3>Thema</h3>
      <div class="seg">${themeBtn('system', 'Systeem')}${themeBtn('light', 'Licht')}${themeBtn('dark', 'Donker')}</div>
      <div class="swatches">${swatches}</div>
    </section>
    <section class="card"><h3>Sneltoetsen</h3>
      <p class="muted small"><kbd>Spatie</kbd> start/pauze · <kbd>Esc</kbd> stop · <kbd>C</kbd> zwevend venster openen/sluiten</p>
      <p class="muted small">Ze werken als het hoofdvenster of het zwevende venster actief is.</p>
    </section>
    <section class="card"><h3>Gegevens</h3>
      <div class="row wrap">
        <button class="btn" data-action="export">Exporteer naar CSV</button>
        <button class="btn" data-action="backup">Back-up maken</button>
        <label class="btn">Back-up terugzetten<input type="file" id="restore" accept=".json,application/json" hidden></label>
      </div>
      <p class="muted small">Alles blijft lokaal in Edge op deze computer. Geen account, geen telemetrie. Maak af en toe een back-up: als je de browsergegevens van Edge wist, ben je je geschiedenis kwijt.</p>
    </section>
    ${ui.message ? `<p class="message">${esc(ui.message)}</p>` : ''}`;
}

function notifyRow(): string {
  const p = notifyPermission();
  if (p === 'granted') return '<p class="muted small">Meldingen staan aan.</p>';
  if (p === 'denied')
    return '<p class="muted small">Meldingen zijn geblokkeerd. Zet ze aan via het slotje links van de adresbalk (of de app-instellingen van Edge).</p>';
  if (p === 'unsupported') return '<p class="muted small">Deze browser ondersteunt geen meldingen.</p>';
  return '<button class="btn" data-action="ask-notify">Meldingen toestaan</button>';
}

/* ---------- publiek ---------- */

const BREATH_STEPS = ['Adem in', 'Houd vast', 'Adem uit', 'Houd vast'];

/** Werkt de ademhalingstekst bij. Geeft false terug als de oefening voorbij is. */
export function updateBreath(root: HTMLElement, since: number, now: number): boolean {
  const b = CONFIG.breaks;
  const sec = (now - since) / 1000;
  const step = Math.floor(sec / b.breathingStepSeconds);
  if (step >= b.breathingRounds * 4) return false;
  const count = b.breathingStepSeconds - Math.floor(sec % b.breathingStepSeconds);
  const label = root.querySelector('#breath-label');
  const round = root.querySelector('#breath-round');
  if (label) label.textContent = `${BREATH_STEPS[step % 4]} · ${count}`;
  if (round) round.textContent = `Ronde ${Math.floor(step / 4) + 1} van ${b.breathingRounds}`;
  return true;
}

/** Elke seconde: enkel tekst en ring aanpassen, geen nieuwe HTML. */
export function updateLive(root: HTMLElement, d: AppData, now: number): void {
  const t = d.timer;
  const ms = t.phase === 'idle' ? idleMinutes(d, now) * 60000 : T.remainingMs(t, now);
  const time = root.querySelector('#time');
  if (time) time.textContent = formatClock(ms);
  const ringEl = root.querySelector<SVGCircleElement>('#ring');
  if (ringEl) ringEl.style.strokeDashoffset = (CIRC * (1 - T.progress(t, now))).toFixed(2);
  const btn = root.querySelector<HTMLButtonElement>('#continue');
  if (btn) {
    const left = lockSecondsLeft(d, now);
    btn.disabled = left > 0;
    btn.textContent = left > 0 ? `Verder studeren (${left} s)` : 'Verder studeren';
  }
}
