/**
 * Zwevend venster dat altijd bovenaan blijft, via Document Picture-in-Picture
 * (Microsoft Edge en Google Chrome 116+). Moet geopend worden vanuit een klik of toets.
 */
import type { Size } from '../state';

interface DocumentPiP {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
}

const api = () => (window as unknown as { documentPictureInPicture?: DocumentPiP }).documentPictureInPicture;

export const isPipSupported = () => !!api();

export async function openPipWindow(
  size: Size,
  onClose: () => void,
  onResize: (size: Size) => void,
): Promise<{ win: Window; root: HTMLElement }> {
  const pip = api();
  if (!pip) throw new Error('niet ondersteund');
  const win = await pip.requestWindow({ width: size.w, height: size.h });

  // dezelfde stijlen als het hoofdvenster
  document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((n) => win.document.head.append(n.cloneNode(true)));
  win.document.title = 'Studietimer';
  const root = win.document.createElement('div');
  root.id = 'app';
  win.document.body.append(root);

  win.addEventListener('pagehide', onClose, { once: true });
  let t: number | undefined;
  win.addEventListener('resize', () => {
    win.clearTimeout(t);
    t = win.setTimeout(() => onResize({ w: win.innerWidth, h: win.innerHeight }), 500);
  });
  return { win, root };
}
