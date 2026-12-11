/**
 * Alarm in een Web Worker. Browsers remmen timers in verborgen vensters sterk af
 * (soms tot 1x per minuut); timers in een worker niet. Zo komt de melding op tijd.
 * We slapen in stukken van max. 5 s, zodat het alarm na slaapstand snel afgaat.
 */
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<number>) => void) | null;
  postMessage(msg: unknown): void;
};

let handle: ReturnType<typeof setTimeout> | undefined;

scope.onmessage = (e) => {
  clearTimeout(handle);
  const at = e.data;
  if (!(at > 0)) return;
  const loop = () => {
    const left = at - Date.now();
    if (left <= 0) {
      scope.postMessage(at);
      return;
    }
    handle = setTimeout(loop, Math.min(left, 5000));
  };
  loop();
};
