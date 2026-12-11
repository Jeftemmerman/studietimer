/**
 * Controller: houdt de toestand bij, voert acties uit en beslist wanneer er
 * ververst wordt. Ontwerpregels voor zuinigheid:
 *  - geen setInterval voor de klok: één setTimeout tot de getoonde seconde verandert;
 *  - niets verversen als er geen venster zichtbaar is of de timer niet loopt;
 *  - het einde van een blok komt van een Web Worker (niet afgeremd in de achtergrond),
 *    met een gewone setTimeout als reserve.
 */
import { CONFIG } from './config';
import { adviseBreak, adviseStudy, BREAK_LABELS, pickTip, tipById } from './core/advice';
import { toCsv } from './core/csv';
import { formatClock } from './core/format';
import { buildBoard, computeScore, newGroupCode, normalizeGroupCode } from './core/social';
import { dayKey } from './core/stats';
import * as T from './core/timer';
import { clamp, type StudySession } from './core/types';
import { initAlarm, setAlarm } from './services/alarm';
import { askNotifyPermission, notify, notifyPermission, playChime, unlockAudio } from './services/notify';
import * as Online from './services/online';
import { isPipSupported, openPipWindow } from './services/pip';
import { flushData, saveData } from './services/storage';
import { setStatus } from './services/status';
import { looksLikeAppData, migrate, newId, type AppData, type Theme } from './state';
import {
  lockSecondsLeft,
  renderCompact,
  renderExpanded,
  updateBreath,
  updateLive,
  type Tab,
  type UiState,
} from './ui/view';

interface Surface {
  win: Window;
  root: HTMLElement;
  kind: 'expanded' | 'compact';
}

let d: AppData;
let main: Surface;
let pip: Surface | null = null;
const ui: UiState = {
  tab: 'timer',
  statsRange: 'week',
  message: '',
  breathingSince: null,
  floatAdviceSeenFor: null,
  board: null,
  boardFetchedAt: null,
  onlineBusy: false,
  onlineError: '',
};

const surfaces = (): Surface[] => (pip ? [main, pip] : [main]);
/** Is er iets zichtbaar dat ververst moet worden? */
const anyVisible = () => !!pip || !document.hidden;

let tickWin: Window = window;
let tickHandle: number | undefined;
let statusHandle: ReturnType<typeof setInterval> | undefined;
let alarmHandle: ReturnType<typeof setTimeout> | undefined;
let breathHandle: ReturnType<typeof setInterval> | undefined;

/* ================= opstart ================= */

export function startApp(el: HTMLElement, data: AppData): void {
  d = data;
  main = { win: window, root: el, kind: 'expanded' };
  applyTheme();
  recoverAfterRestart();
  bindSurface(main);
  initAlarm(checkFinished);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', () => flushData(d));
  afterChange();
  void syncOnline(); // bv. nieuwe week: score bijwerken (enkel als je in een groep zit)
}

/** Liep er een timer af terwijl de app dicht was? Dan netjes afsluiten, zonder melding. */
function recoverAfterRestart(): void {
  const now = Date.now();
  const t = d.timer;
  if (t.phase === 'idle' || !T.isFinished(t, now)) return;
  if (t.phase === 'study') endStudy(now, 'finished', false);
  else endBreak(now, true);
}

/* ================= toestand & verversen ================= */

function persist(): void {
  saveData(d);
}

function render(): void {
  const now = Date.now();
  const t = d.timer;
  const cls = `phase-${t.phase}${T.isPaused(t) ? ' paused' : ''}`;
  for (const s of surfaces()) {
    s.win.document.body.className = `mode-${s.kind} ${cls}`;
    s.root.innerHTML = s.kind === 'compact' ? renderCompact(d, ui) : renderExpanded(d, now, ui, !!pip);
    updateLive(s.root, d, now);
  }
  if (ui.breathingSince !== null) updateBreath(main.root, ui.breathingSince, now);
}

/** Na elke actie: opslaan, alarm plannen, (optioneel) hertekenen, status bijwerken. */
function afterChange(rerender = true): void {
  persist();
  scheduleAlarm();
  if (rerender) render();
  refreshStatus();
  scheduleTick();
  scheduleHiddenStatus();
}

function scheduleAlarm(): void {
  const at = T.endsAt(d.timer);
  setAlarm(at);
  clearTimeout(alarmHandle);
  if (at) alarmHandle = setTimeout(checkFinished, Math.max(0, at - Date.now()) + 50);
}

/**
 * Klok verversen: enkel als er iets zichtbaar is en de timer loopt.
 * Is het zwevende venster open, dan loopt de timer in dát venster
 * (dat is zichtbaar, dus de browser remt het niet af).
 */
function scheduleTick(): void {
  try {
    tickWin.clearTimeout(tickHandle);
  } catch {
    /* venster al gesloten */
  }
  tickHandle = undefined;
  if (!anyVisible() || !T.isRunning(d.timer)) return;
  tickWin = pip?.win ?? window;
  tickHandle = tickWin.setTimeout(tick, T.msUntilDisplayChange(d.timer, Date.now()));
}

function tick(): void {
  const now = Date.now();
  if (T.isFinished(d.timer, now)) {
    checkFinished();
    return;
  }
  const wasLocked = lockSecondsLeft(d, now - 1000) > 0;
  for (const s of surfaces()) updateLive(s.root, d, now);
  if (wasLocked && lockSecondsLeft(d, now) === 0) main.root.querySelector('#continue')?.classList.add('unlocked');
  refreshStatus();
  scheduleTick();
}

/** Niets zichtbaar: titel/badge maar af en toe bijwerken (minuten volstaan dan). */
function scheduleHiddenStatus(): void {
  clearInterval(statusHandle);
  if (!anyVisible() && T.isRunning(d.timer)) statusHandle = setInterval(refreshStatus, 30_000);
}

function onVisibilityChange(): void {
  if (anyVisible()) {
    checkFinished();
    for (const s of surfaces()) updateLive(s.root, d, Date.now());
  }
  refreshStatus();
  scheduleTick();
  scheduleHiddenStatus();
}

/** Venstertitel (taakbalk) + minuten op het app-icoon. */
function refreshStatus(): void {
  const t = d.timer;
  if (t.phase === 'idle') {
    setStatus('Studietimer', null);
    return;
  }
  const rem = T.remainingMs(t, Date.now());
  const min = Math.max(1, Math.ceil(rem / 60000));
  const clock = anyVisible() ? formatClock(rem) : `nog ${min} min`;
  const what = t.phase === 'study' ? d.subject || 'Studeren' : BREAK_LABELS[t.breakType ?? 'short'];
  const paused = T.isPaused(t) ? ' (gepauzeerd)' : '';
  setStatus(`${clock}${paused} · ${what} — Studietimer`, min);
}

/* ================= timerlogica ================= */

function chosenMinutes(now: number): number {
  return d.customMin ?? adviseStudy(d.sessions, new Date(now)).minutes;
}

function startStudy(now: number): void {
  if (!d.subject) d.subject = d.settings.subjects[0] ?? 'Algemeen';
  d.timer = T.startPhase('study', chosenMinutes(now) * 60000, now);
  d.customMin = null;
  d.breakInfo = null;
}

/** Studieblok afsluiten en bewaren. 'stop' = geen pauze erna. */
function endStudy(now: number, how: 'finished' | 'skip' | 'stop', withBreak = true): void {
  const t = d.timer;
  const end = how === 'finished' ? (T.endsAt(t) ?? now) : now;
  const actual = T.elapsedMs(t, end);
  if (actual >= CONFIG.record.minSeconds * 1000) {
    const s: StudySession = {
      id: newId(),
      kind: 'study',
      subject: d.subject || 'Algemeen',
      start: t.phaseStartedAt ?? end - actual,
      end,
      plannedMin: Math.round(t.durationMs / 60000),
      actualMs: actual,
      stoppedEarly: actual < t.durationMs * CONFIG.study.earlyStopRatio,
    };
    if (d.task.trim()) s.task = d.task.trim();
    d.sessions.push(s);
    d.pendingRatingId = s.id;
  }
  d.task = '';
  d.timer = T.idleTimer();
  if (how !== 'stop' && withBreak) startBreak(now);
  void syncOnline(true); // nieuwe score naar je groep
}

function startBreak(now: number): void {
  const advice = adviseBreak(d.sessions, new Date(now));
  const tip = pickTip(CONFIG.tips, d.lastTipId);
  d.lastTipId = tip.id;
  d.breakInfo = { advice, tipId: tip.id };
  d.timer = T.startPhase('break', advice.minutes * 60000, now, advice.type);
  stopBreathing(false);
}

function endBreak(now: number, finished = false): void {
  const t = d.timer;
  const end = finished ? (T.endsAt(t) ?? now) : now;
  const actual = T.elapsedMs(t, end);
  d.sessions.push({
    id: newId(),
    kind: 'break',
    breakType: t.breakType ?? 'short',
    start: t.phaseStartedAt ?? end - actual,
    end,
    plannedMin: Math.round(t.durationMs / 60000),
    actualMs: actual,
  });
  d.timer = T.idleTimer();
  d.breakInfo = null;
  stopBreathing(false);
}

/** Idempotent: mag zo vaak aangeroepen worden als je wil (alarm, tick, zichtbaar worden). */
function checkFinished(): void {
  const now = Date.now();
  if (d.timer.phase === 'idle' || !T.isFinished(d.timer, now)) return;
  const sound = { volume: d.settings.volume, silent: d.settings.silent };
  if (d.timer.phase === 'study') {
    endStudy(now, 'finished');
    ui.tab = 'timer'; // toon meteen het pauze-advies
    ui.message = '';
    const info = d.breakInfo;
    if (info) {
      const tip = tipById(info.tipId);
      void notify(
        `Blok klaar! Neem ${info.advice.minutes} min pauze`,
        `${BREAK_LABELS[info.advice.type]} van ${info.advice.minutes} min.\nWat: ${tip.text}`,
        'study',
        sound,
      );
    }
  } else {
    endBreak(now, true);
    const adv = adviseStudy(d.sessions, new Date(now));
    void notify('Pauze voorbij', `Klaar voor het volgende blok? Advies: ${adv.minutes} min.`, 'break', sound);
  }
  afterChange();
}

/* ================= acties ================= */

function startPause(): void {
  const now = Date.now();
  if (d.timer.phase === 'idle') {
    // eerste keer: toestemming voor meldingen vragen (moet vanuit een klik)
    if (notifyPermission() === 'default') void askNotifyPermission();
    startStudy(now);
  } else d.timer = T.togglePause(d.timer, now);
  afterChange();
}

function stop(): void {
  const now = Date.now();
  if (d.timer.phase === 'study') endStudy(now, 'stop');
  else if (d.timer.phase === 'break') endBreak(now);
  else return;
  afterChange();
}

function skip(): void {
  const now = Date.now();
  if (d.timer.phase === 'study') endStudy(now, 'skip');
  else if (d.timer.phase === 'break') endBreak(now);
  else return;
  afterChange();
}

function continueStudy(): void {
  const now = Date.now();
  if (d.timer.phase !== 'break' || lockSecondsLeft(d, now) > 0) return;
  endBreak(now);
  startStudy(now);
  afterChange();
}

/** Zwevend venster openen of sluiten. Moet rechtstreeks vanuit een klik/toets gebeuren. */
function toggleFloating(): void {
  if (pip) {
    pip.win.close(); // 'pagehide' ruimt op
    return;
  }
  if (!isPipSupported()) {
    ui.message = 'Het zwevende venster werkt alleen in Microsoft Edge of Google Chrome (versie 116 of nieuwer).';
    ui.tab = 'timer';
    render();
    return;
  }
  openPipWindow(d.floatingSize, onFloatingClosed, (size) => {
    d.floatingSize = size;
    persist();
  })
    .then(({ win, root }) => {
      pip = { win, root, kind: 'compact' };
      applyTheme();
      bindSurface(pip);
      afterChange();
    })
    .catch((e) => {
      ui.message = `Het zwevende venster kon niet openen (${e}).`;
      render();
    });
}

function onFloatingClosed(): void {
  pip = null;
  tickWin = window;
  afterChange();
}

function pendingSession(): StudySession | undefined {
  return d.sessions.find((s) => s.id === d.pendingRatingId) as StudySession | undefined;
}

function rate(value: number): void {
  const s = pendingSession();
  if (!s) return;
  s.focus = clamp(value, 1, 5);
  if (!s.task || s.taskDone !== undefined) d.pendingRatingId = null;
  afterChange();
}

function setTaskDone(done: boolean): void {
  const s = pendingSession();
  if (!s) return;
  s.taskDone = done;
  if (s.focus !== undefined) d.pendingRatingId = null;
  afterChange();
}

function adjustMinutes(delta: number): void {
  const m = CONFIG.manual;
  const cur = chosenMinutes(Date.now());
  // naar het dichtstbijzijnde veelvoud van de stap
  const next =
    delta > 0
      ? Math.floor(cur / m.stepMin) * m.stepMin + m.stepMin
      : Math.ceil(cur / m.stepMin) * m.stepMin - m.stepMin;
  d.customMin = clamp(next, m.minMin, m.maxMin);
  afterChange();
}

function startBreathing(): void {
  ui.breathingSince = Date.now();
  render();
  clearInterval(breathHandle);
  breathHandle = setInterval(() => {
    if (ui.breathingSince === null || !updateBreath(main.root, ui.breathingSince, Date.now())) stopBreathing(true);
  }, 250);
}

function stopBreathing(rerender: boolean): void {
  clearInterval(breathHandle);
  breathHandle = undefined;
  if (ui.breathingSince === null) return;
  ui.breathingSince = null;
  if (rerender) render();
}

function download(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCsv(): void {
  download(`studiesessies-${dayKey(Date.now())}.csv`, toCsv(d.sessions), 'text/csv;charset=utf-8');
  ui.message = 'CSV gedownload (zie je map Downloads).';
  render();
}

function backup(): void {
  download(`studietimer-backup-${dayKey(Date.now())}.json`, JSON.stringify(d), 'application/json');
  ui.message = 'Back-up gedownload (zie je map Downloads).';
  render();
}

async function restore(file: File): Promise<void> {
  try {
    const raw: unknown = JSON.parse(await file.text());
    if (!looksLikeAppData(raw)) throw new Error('geen back-up');
    const next = migrate(raw);
    const ok = confirm(
      `Dit vervangt al je huidige gegevens door de back-up (${next.sessions.length} sessies). Doorgaan?`,
    );
    if (!ok) return;
    d = next;
    applyTheme();
    ui.message = 'Back-up teruggezet.';
    afterChange();
  } catch {
    ui.message = 'Dit bestand is geen geldige Studietimer-back-up.';
    render();
  }
}

/* ================= online leaderbord ================= */

let lastPush = 0;

/** Netwerkactie uitvoeren met "bezig"-status en een Nederlandstalige foutmelding. */
async function online(job: () => Promise<void>): Promise<void> {
  if (ui.onlineBusy) return;
  ui.onlineBusy = true;
  ui.onlineError = '';
  if (ui.tab === 'friends') render();
  try {
    await job();
  } catch (e) {
    ui.onlineError = e instanceof Online.OnlineError ? e.message : `Er liep iets mis (${String(e)}).`;
  } finally {
    ui.onlineBusy = false;
    if (ui.tab === 'friends') render();
  }
}

async function loadBoard(): Promise<void> {
  const g = d.online.group;
  if (!g) return;
  ui.board = buildBoard(await Online.fetchBoard(g.code), Online.myUserId(), Date.now());
  ui.boardFetchedAt = Date.now();
}

/**
 * Score doorsturen (als je in een groep zit) en, als het tabblad open staat, het bord ophalen.
 * Zonder force hoogstens één keer per CONFIG.online.minSyncSeconds.
 */
async function syncOnline(force = false): Promise<void> {
  const g = d.online.group;
  if (!g || !Online.isOnlineConfigured() || !navigator.onLine) return;
  const now = Date.now();
  const push = force || now - lastPush > CONFIG.online.minSyncSeconds * 1000;
  if (!push && ui.tab !== 'friends') return;
  await online(async () => {
    if (push) {
      await Online.pushScore(g.code, d.online.nickname || 'Anoniem', computeScore(d.sessions, now));
      lastPush = now;
    }
    if (ui.tab === 'friends') await loadBoard();
  });
}

function readNickname(): string | null {
  const nick = d.online.nickname.trim().slice(0, CONFIG.online.maxNicknameLength);
  if (!nick) {
    ui.onlineError = 'Kies eerst een bijnaam.';
    render();
    main.root.querySelector<HTMLInputElement>('#nickname')?.focus();
    return null;
  }
  d.online.nickname = nick;
  return nick;
}

function joinGroup(input: string): void {
  const nick = readNickname();
  if (!nick) return;
  const code = normalizeGroupCode(input);
  if (!code) {
    ui.onlineError = 'Een groepscode bestaat uit 6 letters en cijfers.';
    return render();
  }
  void online(async () => {
    d.online.group = await Online.joinGroup(code, nick, computeScore(d.sessions, Date.now()));
    lastPush = Date.now();
    persist();
    await loadBoard();
  });
}

function createGroup(name: string): void {
  const nick = readNickname();
  if (!nick) return;
  const groupName = name.trim().slice(0, CONFIG.online.maxGroupNameLength) || `Groep van ${nick}`;
  void online(async () => {
    const score = computeScore(d.sessions, Date.now());
    for (let attempt = 0; ; attempt++) {
      try {
        d.online.group = await Online.createGroup(newGroupCode(), groupName, nick, score);
        break;
      } catch (e) {
        if (attempt >= 2 || !(e instanceof Online.OnlineError) || !e.message.includes('bestaat al')) throw e;
      }
    }
    lastPush = Date.now();
    persist();
    await loadBoard();
  });
}

function leaveGroup(): void {
  const g = d.online.group;
  if (!g || !confirm(`Groep "${g.name}" verlaten? Je score verdwijnt uit hun leaderbord.`)) return;
  void online(async () => {
    await Online.leaveGroup(g.code);
    d.online.group = null;
    ui.board = null;
    ui.boardFetchedAt = null;
    persist();
  });
}

function copyInvite(): void {
  const g = d.online.group;
  if (!g) return;
  const link = location.protocol === 'https:' ? `\nApp: ${location.origin}${location.pathname}` : '';
  const text = `Doe mee met mijn studiegroep "${g.name}" in Studietimer! Groepscode: ${g.code}${link}`;
  navigator.clipboard
    .writeText(text)
    .then(() => (ui.onlineError = ''))
    .catch(() => (ui.onlineError = `Kopiëren lukte niet. De code is ${g.code}.`))
    .finally(() => {
      ui.message = '';
      render();
      const btn = main.root.querySelector<HTMLButtonElement>('[data-action="copy-invite"]');
      if (btn && !ui.onlineError) btn.textContent = 'Gekopieerd!';
    });
}

function applyTheme(): void {
  for (const s of surfaces()) {
    const el = s.win.document.documentElement;
    el.dataset.theme = d.settings.theme;
    el.style.setProperty('--accent', CONFIG.accents[d.settings.accent] ?? CONFIG.accents.blauw);
  }
}

/* ================= events ================= */

function handleAction(action: string, ds: DOMStringMap): void {
  switch (action) {
    case 'start-pause':
      return startPause();
    case 'stop':
      return stop();
    case 'skip':
      return skip();
    case 'continue':
      return continueStudy();
    case 'toggle-mode':
      return toggleFloating();
    case 'tab':
      ui.tab = (ds.tab as Tab) ?? 'timer';
      ui.message = '';
      ui.onlineError = '';
      render();
      if (ui.tab === 'friends') void syncOnline();
      return;
    case 'board-refresh':
      return void syncOnline();
    case 'copy-invite':
      return copyInvite();
    case 'leave-group':
      return leaveGroup();
    case 'rate':
      return rate(Number(ds.value));
    case 'task-done':
      return setTaskDone(ds.value === '1');
    case 'dismiss-float-advice':
      ui.floatAdviceSeenFor = d.timer.phaseStartedAt;
      return render();
    case 'dismiss-rating':
      d.pendingRatingId = null;
      return afterChange();
    case 'use-advice':
      d.customMin = null;
      return afterChange();
    case 'min-dec':
      return adjustMinutes(-1);
    case 'min-inc':
      return adjustMinutes(1);
    case 'new-tip':
      if (d.breakInfo) {
        const tip = pickTip(CONFIG.tips, d.breakInfo.tipId);
        d.breakInfo.tipId = d.lastTipId = tip.id;
      }
      return afterChange();
    case 'breathe':
      return startBreathing();
    case 'breathe-stop':
      return stopBreathing(true);
    case 'stats-range':
      ui.statsRange = ds.value === 'all' ? 'all' : 'week';
      return render();
    case 'export':
      return exportCsv();
    case 'backup':
      return backup();
    case 'ask-notify':
      void askNotifyPermission().then(() => render());
      return;
    case 'remove-subject':
      d.settings.subjects.splice(Number(ds.index), 1);
      return afterChange();
    case 'theme':
      d.settings.theme = (ds.value as Theme) ?? 'system';
      applyTheme();
      return afterChange();
    case 'accent':
      d.settings.accent = ds.value ?? 'blauw';
      applyTheme();
      return afterChange();
    case 'test-sound':
      return void playChime('study', d.settings.volume);
  }
}

function bindSurface(s: Surface): void {
  const { root } = s;
  root.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (!el || (el as HTMLButtonElement).disabled) return;
    unlockAudio();
    handleAction(el.dataset.action ?? '', el.dataset);
  });

  root.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    switch (el.id) {
      case 'task':
        d.task = el.value;
        return persist();
      case 'minutes': {
        const v = Number.parseInt(el.value, 10);
        if (Number.isFinite(v) && v >= CONFIG.manual.minMin && v <= CONFIG.manual.maxMin) {
          d.customMin = v;
          updateLive(root, d, Date.now());
          persist();
        }
        return;
      }
      case 'volume':
        d.settings.volume = Number(el.value) / 100;
        return persist();
      case 'nickname':
        d.online.nickname = el.value;
        return persist();
    }
  });

  root.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    const st = d.settings;
    switch (el.id) {
      case 'subject':
        d.subject = el.value;
        return persist();
      case 'minutes':
        return render(); // ongeldige invoer terugzetten
      case 'goal-value': {
        const v = Number(el.value);
        if (v > 0) st.goal.value = Math.min(24, v);
        return persist();
      }
      case 'goal-type':
        st.goal.type = el.value === 'hours' ? 'hours' : 'blocks';
        return persist();
      case 'silent':
        st.silent = el.checked;
        return persist();
      case 'break-lock':
        st.breakLock = el.checked;
        return persist();
      case 'volume':
        unlockAudio();
        return void playChime('break', st.volume);
      case 'restore': {
        const file = el.files?.[0];
        el.value = '';
        if (file) void restore(file);
        return;
      }
    }
  });

  root.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    if (form.dataset.form === 'join-group')
      return joinGroup(form.querySelector<HTMLInputElement>('#join-code')?.value ?? '');
    if (form.dataset.form === 'create-group')
      return createGroup(form.querySelector<HTMLInputElement>('#group-name')?.value ?? '');
    if (form.dataset.form !== 'add-subject') return;
    const name = form.querySelector<HTMLInputElement>('#new-subject')?.value.trim() ?? '';
    const exists = d.settings.subjects.some((x) => x.toLowerCase() === name.toLowerCase());
    if (name && !exists) {
      d.settings.subjects.push(name);
      afterChange();
      root.querySelector<HTMLInputElement>('#new-subject')?.focus();
    }
  });

  s.win.document.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement;
    if (target.matches?.('input, select, textarea')) {
      if (e.key === 'Escape') target.blur();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.key === ' ') {
      e.preventDefault(); // geen dubbele klik op een gefocuste knop
      unlockAudio();
      startPause();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      stop();
    } else if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      toggleFloating();
    }
  });
}
