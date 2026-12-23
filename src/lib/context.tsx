import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { must, sb, type Row } from './supabase';
import { allowed, type Role } from './roles';

interface Ctx {
  session: Session | null; loading: boolean; recovering: boolean; error: string;
  memberships: Row[]; business: Row | null; bid: string; roles: Role[];
  can: (area: string) => boolean; select: (id: string) => void; refresh: () => Promise<void>; doneRecovering: () => void;
}
const C = createContext<Ctx>(null as never);
export const useApp = () => useContext(C);
const KEY = 'fiq.business';

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [memberships, setMemberships] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [recovering, setRecovering] = useState(false);
  const [current, setCurrent] = useState(localStorage.getItem(KEY) || '');

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = sb.auth.onAuthStateChange((event, s) => { setSession(s); if (event === 'PASSWORD_RECOVERY') setRecovering(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = session?.user.id;
  const refresh = useCallback(async () => {
    if (!uid) return setMemberships(null);
    try {
      setMemberships(await must(sb.from('memberships').select('*, businesses(*)').eq('user_id', uid).order('created_at')));
      setError('');
    } catch (e) { setError((e as Error).message); setMemberships([]); }
  }, [uid]);
  useEffect(() => { refresh(); }, [refresh]);

  const m = memberships?.find((x) => x.business_id === current) ?? memberships?.[0];
  const roles = (m?.roles ?? []) as Role[];
  const select = (id: string) => { localStorage.setItem(KEY, id); setCurrent(id); };

  return (
    <C.Provider value={{ session, recovering, error, loading: !ready || (!!uid && memberships === null), memberships: memberships ?? [],
      business: m?.businesses ?? null, bid: m?.business_id ?? '', roles, can: (a) => allowed(roles, a), select, refresh,
      doneRecovering: () => setRecovering(false) }}>
      {children}
    </C.Provider>
  );
}
