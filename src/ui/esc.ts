const MAP: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** HTML-escape voor tekst die de gebruiker zelf intypte (vakken, taken). */
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => MAP[c]);
