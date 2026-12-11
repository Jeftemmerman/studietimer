/**
 * Vervangt het systeemvak-icoon: de resterende tijd staat in de venstertitel
 * (zichtbaar in de taakbalk) en als getal (minuten) op het app-icoon in de taakbalk.
 * Er wordt enkel iets aangepast als de waarde echt veranderde.
 */
type BadgeNavigator = Navigator & {
  setAppBadge?: (n?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

let lastTitle = '';
let lastBadge: number | null | undefined;

export function setStatus(title: string, badgeMinutes: number | null): void {
  if (title !== lastTitle) {
    document.title = title;
    lastTitle = title;
  }
  if (badgeMinutes !== lastBadge) {
    lastBadge = badgeMinutes;
    const nav = navigator as BadgeNavigator;
    const p = badgeMinutes === null ? nav.clearAppBadge?.() : nav.setAppBadge?.(badgeMinutes);
    p?.catch(() => {});
  }
}
