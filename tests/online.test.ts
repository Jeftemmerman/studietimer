import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../src/config';
import * as Online from '../src/services/online';

/** Nagebootste Supabase: we controleren welke verzoeken de app stuurt. */
const store = new Map<string, string>();
const calls: { url: string; init: RequestInit }[] = [];
let responder: (url: string, init: RequestInit) => Response;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const token = (id = 'user-1') =>
  json({ access_token: `jwt-${id}`, refresh_token: 'r1', expires_in: 3600, user: { id } });

const score = { week_start: '2026-12-07', week_minutes: 50, week_blocks: 2, total_minutes: 300, streak: 3 };

beforeEach(() => {
  store.clear();
  calls.length = 0;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    return responder(url, init);
  });
  (CONFIG.online as { supabaseUrl: string }).supabaseUrl = 'https://demo.supabase.co/';
  (CONFIG.online as { supabaseKey: string }).supabaseKey = 'public-key';
});

describe('online', () => {
  it('maakt eerst een anoniem account en stuurt dan de score met dat token', async () => {
    responder = (url) => (url.includes('/auth/v1/signup') ? token() : new Response(null, { status: 201 }));
    await Online.pushScore('ABCD23', 'Jef', score);

    expect(calls[0].url).toBe('https://demo.supabase.co/auth/v1/signup');
    const up = calls[1];
    expect(up.url).toBe('https://demo.supabase.co/rest/v1/members?on_conflict=group_code,user_id');
    const h = up.init.headers as Record<string, string>;
    expect(h.Authorization).toBe('Bearer jwt-user-1');
    expect(h.apikey).toBe('public-key');
    expect(JSON.parse(up.init.body as string)).toEqual({
      group_code: 'ABCD23',
      user_id: 'user-1',
      nickname: 'Jef',
      ...score,
    });
    expect(Online.myUserId()).toBe('user-1');
  });

  it('hergebruikt een geldig token', async () => {
    responder = (url) => (url.includes('/auth/') ? token() : json([]));
    await Online.fetchBoard('ABCD23');
    await Online.fetchBoard('ABCD23');
    expect(calls.filter((c) => c.url.includes('/auth/'))).toHaveLength(1);
  });

  it('geeft een duidelijke fout bij een onbestaande groepscode', async () => {
    responder = (url) => (url.includes('/auth/') ? token() : json({ code: '23503' }, 409));
    await expect(Online.joinGroup('ZZZZ22', 'Jef', score)).rejects.toThrow('Geen groep gevonden');
  });

  it('meldt dat anonieme login uit staat', async () => {
    responder = () => json({ error_code: 'anonymous_provider_disabled' }, 422);
    await expect(Online.fetchBoard('ABCD23')).rejects.toThrow('Anonieme login staat uit');
  });

  it('meldt geen verbinding als fetch faalt', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(Online.fetchBoard('ABCD23')).rejects.toThrow('Geen verbinding');
  });

  it('vraagt een nieuw token als het oude (bijna) verlopen is', async () => {
    store.set(
      'studietimer-online-auth',
      JSON.stringify({ userId: 'user-1', accessToken: 'old', refreshToken: 'r0', expiresAt: 0 }),
    );
    responder = (url) => (url.includes('grant_type=refresh_token') ? token() : json([]));
    await Online.fetchBoard('ABCD23');
    expect(calls[0].url).toContain('/auth/v1/token?grant_type=refresh_token');
    expect((calls[1].init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-user-1');
  });
});
