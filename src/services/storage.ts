/**
 * Lokale opslag in de browser (localStorage) als één klein JSON-object.
 * Blijft op deze computer; er gaat niets naar een server.
 * Gebruik in de app af en toe "Back-up maken" voor de zekerheid.
 */
const KEY = 'studietimer';

let timer: ReturnType<typeof setTimeout> | undefined;
let pending: unknown = null;

export function loadData(): unknown {
  const raw = localStorage.getItem(KEY);
  return raw ? JSON.parse(raw) : undefined;
}

function write(data: unknown): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (e) {
    console.error('Opslaan mislukt', e);
  }
}

/** Bewaart met een kleine vertraging, zodat snelle wijzigingen samen één schrijfactie worden. */
export function saveData(data: unknown): void {
  pending = data;
  clearTimeout(timer);
  timer = setTimeout(flushPending, 300);
}

function flushPending(): void {
  if (pending === null) return;
  const d = pending;
  pending = null;
  write(d);
}

/** Meteen wegschrijven (bv. als het venster sluit). */
export function flushData(data: unknown): void {
  clearTimeout(timer);
  pending = null;
  write(data);
}

/** Vraag de browser om de gegevens nooit automatisch op te ruimen. */
export function requestPersistentStorage(): void {
  navigator.storage?.persist?.().catch(() => {});
}
