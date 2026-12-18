import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, errMsg } from './lib';

export type Me = { rid: string; name: string; role: 'student' | 'admin' };
type Ctx = { me: Me | null; loading: boolean; error: string; signOut: () => Promise<void>; refresh: (code?: string) => Promise<Me | null> };
const AuthCtx = createContext<Ctx>({ me: null, loading: true, error: '', signOut: async () => {}, refresh: async () => null });
export const useMe = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = async (code?: string): Promise<Me | null> => {
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) { setMe(null); return null; }
    const { data, error } = await supabase.rpc('claim_profile', { p_code: code ?? null });
    if (error) { setMe(null); setError(errMsg(error)); return null; }
    const row = data?.[0];
    const m = row ? { rid: row.roster_id, name: row.name, role: row.role } as Me : null;
    setMe(m); setError('');
    return m;
  };

  useEffect(() => {
    (async () => { await refresh(); setLoading(false); })();
    const { data } = supabase.auth.onAuthStateChange((ev) => {
      if (ev === 'SIGNED_OUT') setMe(null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    try { await supabase.auth.signOut({ scope: 'local' }); } catch {}
    setMe(null);
    location.hash = '#/';
  };
  return <AuthCtx.Provider value={{ me, loading, error, signOut, refresh }}>{children}</AuthCtx.Provider>;
}
