/**
 * Melding (Windows-melding via Edge) + een zacht belletje, gemaakt met WebAudio
 * (geen audiobestand nodig).
 */
let ctx: AudioContext | null = null;
let suspendTimer: ReturnType<typeof setTimeout> | undefined;

/** Aanroepen bij een klik: browsers laten pas geluid toe na interactie. */
export function unlockAudio(): void {
  if (ctx) return;
  try {
    ctx = new AudioContext();
    // meteen weer laten slapen: een actieve AudioContext kost CPU
    void ctx.suspend();
  } catch {
    ctx = null;
  }
}

export type ChimeKind = 'study' | 'break';

export async function playChime(kind: ChimeKind, volume: number): Promise<void> {
  if (!ctx || volume <= 0) return;
  try {
    await ctx.resume();
  } catch {
    return;
  }
  const c = ctx;
  // studieblok klaar: stijgend (E5 -> A5); pauze klaar: dalend
  const notes = kind === 'study' ? [659.25, 880] : [880, 659.25];
  const t0 = c.currentTime + 0.05;
  const peak = 0.3 * Math.min(1, volume);
  notes.forEach((freq, i) => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const st = t0 + i * 0.35;
    gain.gain.setValueAtTime(0.0001, st);
    gain.gain.exponentialRampToValueAtTime(peak, st + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, st + 1.2);
    osc.connect(gain).connect(c.destination);
    osc.start(st);
    osc.stop(st + 1.25);
  });
  clearTimeout(suspendTimer);
  suspendTimer = setTimeout(() => void c.suspend(), 2000);
}

export type Permission = NotificationPermission | 'unsupported';

export function notifyPermission(): Permission {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

/** Vraagt toestemming (moet vanuit een klik of toetsaanslag). */
export async function askNotifyPermission(): Promise<Permission> {
  if (notifyPermission() !== 'default') return notifyPermission();
  try {
    return await Notification.requestPermission();
  } catch {
    return notifyPermission();
  }
}

export async function notify(
  title: string,
  body: string,
  kind: ChimeKind,
  sound: { volume: number; silent: boolean },
): Promise<void> {
  if (!sound.silent) void playChime(kind, sound.volume);
  if (notifyPermission() !== 'granted') return;
  // silent: geen extra Windows-geluid; ons eigen belletje volgt de volume-instelling
  const options: NotificationOptions = { body, silent: true, tag: 'studietimer', icon: './icons/icon-192.png' };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, options);
    else new Notification(title, options);
  } catch (e) {
    console.warn('Melding mislukt', e);
  }
}
