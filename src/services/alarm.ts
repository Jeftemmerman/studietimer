let worker: Worker | null = null;

/** Start de alarm-worker; cb wordt aangeroepen op het eindmoment. */
export function initAlarm(cb: () => void): void {
  try {
    worker = new Worker(new URL('./alarm.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = () => cb();
  } catch (e) {
    console.warn('Alarm-worker niet beschikbaar', e);
    worker = null;
  }
}

/** Plant het alarm op een wandklok-tijdstip (ms); null = annuleren. */
export function setAlarm(at: number | null): void {
  worker?.postMessage(at ?? 0);
}
