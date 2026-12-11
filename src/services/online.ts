/**
 * Online leaderbord via Supabase, met gewone fetch() (geen extra bibliotheek).
 *  - Anoniem account: Supabase Auth "anonymous sign-in" (geen e-mail of wachtwoord).
 *  - Gegevens: tabellen groups + members (zie supabase/schema.sql).
 * Er wordt alleen iets verstuurd als je zelf een groep maakt of ermee meedoet.
 */
import { CONFIG } from '../config';
import type { MemberRow, Score } from '../core/social';

const AUTH_KEY = 'studietimer-online-auth';

interface AuthSession {
  userId: string;
  accessToken: string;
  refreshToken: string;
  /** seconden sinds 1970 */
  expiresAt: number;
}

export class OnlineError extends Error {}

const base = () => CONFIG.online.supabaseUrl.replace(/\/+$/, '');

export const isOnlineConfigured = (): boolean => !!(CONFIG.online.supabaseUrl && CONFIG.online.supabaseKey);

function loadAuth(): AuthSession | null {
  try {
    const raw = JSON.parse(localStorage.getItem(AUTH_KEY) ?? 'null') as AuthSession | null;
    return raw && typeof raw.accessToken === 'string' && typeof raw.userId === 'string' ? raw : null;
  } catch {
    return null;
  }
}

function saveAuth(a: AuthSession | null): void {
  if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a));
  else localStorage.removeItem(AUTH_KEY);
}

export const myUserId = (): string | null => loadAuth()?.userId ?? null;

async function request(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new OnlineError('Geen verbinding met de server. Ben je online?');
  }
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  expires_in?: number;
  user?: { id: string };
}

function toSession(t: TokenResponse): AuthSession {
  if (!t.access_token || !t.user?.id) throw new OnlineError('Onverwacht antwoord van de server.');
  return {
    userId: t.user.id,
    accessToken: t.access_token,
    refreshToken: t.refresh_token,
    expiresAt: t.expires_at ?? Math.floor(Date.now() / 1000) + (t.expires_in ?? 3600),
  };
}

async function authCall(path: string, body: unknown): Promise<Response> {
  return request(`${base()}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: CONFIG.online.supabaseKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function signInAnonymously(): Promise<AuthSession> {
  const res = await authCall('signup', { data: {} });
  if (!res.ok) {
    if (res.status === 422 || res.status === 400)
      throw new OnlineError('Anonieme login staat uit. Zet "Allow anonymous sign-ins" aan in Supabase.');
    if (res.status === 429) throw new OnlineError('Te veel aanmeldingen. Probeer het over een uurtje opnieuw.');
    throw new OnlineError(`Aanmelden mislukt (fout ${res.status}).`);
  }
  const s = toSession((await res.json()) as TokenResponse);
  saveAuth(s);
  return s;
}

async function refresh(a: AuthSession): Promise<AuthSession | null> {
  const res = await authCall('token?grant_type=refresh_token', { refresh_token: a.refreshToken });
  if (!res.ok) return null;
  const s = toSession((await res.json()) as TokenResponse);
  saveAuth(s);
  return s;
}

/** Geldig account, zo nodig aangemaakt of vernieuwd. */
async function session(): Promise<AuthSession> {
  if (!isOnlineConfigured()) throw new OnlineError('Het online leaderbord is nog niet ingesteld.');
  const a = loadAuth();
  if (!a) return signInAnonymously();
  if (a.expiresAt - Date.now() / 1000 > 60) return a;
  return (await refresh(a)) ?? signInAnonymously();
}

async function rest(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const a = await session();
  const res = await request(`${base()}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: CONFIG.online.supabaseKey,
      Authorization: `Bearer ${a.accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (res.status === 401 && retry) {
    // token ingetrokken of verlopen: één keer opnieuw proberen
    saveAuth({ ...a, expiresAt: 0 });
    return rest(path, init, false);
  }
  return res;
}

async function failure(res: Response, what: string): Promise<never> {
  let code = '';
  try {
    code = ((await res.json()) as { code?: string }).code ?? '';
  } catch {
    /* geen JSON */
  }
  if (code === '23503') throw new OnlineError('Geen groep gevonden met deze code.');
  if (code === '23514') throw new OnlineError('Ongeldige invoer (te lang of leeg?).');
  if (res.status === 404 || code === '42P01')
    throw new OnlineError('De tabellen bestaan nog niet. Voer supabase/schema.sql uit in Supabase.');
  throw new OnlineError(`${what} mislukt (fout ${res.status}${code ? `, ${code}` : ''}).`);
}

export interface GroupInfo {
  code: string;
  name: string;
}

async function upsertMember(code: string, nickname: string, score: Score): Promise<void> {
  const a = await session();
  const res = await rest('members?on_conflict=group_code,user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ group_code: code, user_id: a.userId, nickname, ...score }),
  });
  if (!res.ok) await failure(res, 'Score doorsturen');
}

async function groupName(code: string): Promise<string> {
  const res = await rest(`groups?code=eq.${encodeURIComponent(code)}&select=name`);
  if (!res.ok) await failure(res, 'Groep ophalen');
  const rows = (await res.json()) as { name: string }[];
  return rows[0]?.name ?? code;
}

export async function createGroup(code: string, name: string, nickname: string, score: Score): Promise<GroupInfo> {
  const res = await rest('groups', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ code, name }),
  });
  if (res.status === 409) throw new OnlineError('Deze code bestaat al, probeer opnieuw.');
  if (!res.ok) await failure(res, 'Groep maken');
  await upsertMember(code, nickname, score);
  return { code, name };
}

export async function joinGroup(code: string, nickname: string, score: Score): Promise<GroupInfo> {
  await upsertMember(code, nickname, score);
  return { code, name: await groupName(code) };
}

export const pushScore = upsertMember;

export async function fetchBoard(code: string): Promise<MemberRow[]> {
  const cols = 'user_id,nickname,week_start,week_minutes,week_blocks,total_minutes,streak,updated_at';
  const res = await rest(`members?group_code=eq.${encodeURIComponent(code)}&select=${cols}`);
  if (!res.ok) await failure(res, 'Leaderbord ophalen');
  return (await res.json()) as MemberRow[];
}

export async function leaveGroup(code: string): Promise<void> {
  const id = myUserId();
  if (!id) return;
  const res = await rest(`members?group_code=eq.${encodeURIComponent(code)}&user_id=eq.${id}`, { method: 'DELETE' });
  if (!res.ok) await failure(res, 'Groep verlaten');
}
