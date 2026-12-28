'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getMessages, type Locale, type Messages } from '@property-book/i18n';
import type { AuthUser } from '@/lib/auth';

interface AppStateContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: Messages;
  savedIds: string[];
  toggleSaved: (id: string) => void;
  likedIds: string[];
  toggleLiked: (id: string) => void;
  followedSlugs: string[];
  toggleFollow: (slug: string) => void;
  user: AuthUser | null;
  authLoading: boolean;
  accessToken: string | null;
  setSession: (user: AuthUser | null, token?: string | null) => void;
  clearSession: () => Promise<void>;
  toast: string | null;
  showToast: (msg: string) => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en');
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [followedSlugs, setFollowedSlugs] = useState<string[]>([]);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem('pb_locale', l);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setSession = useCallback((nextUser: AuthUser | null, token: string | null = null) => {
    setUser(nextUser);
    if (token !== undefined) setAccessToken(token);
    if (nextUser?.preferred_language && ['en', 'si', 'ta'].includes(nextUser.preferred_language)) {
      setLocaleState(nextUser.preferred_language);
      try {
        localStorage.setItem('pb_locale', nextUser.preferred_language);
      } catch {
        // ignore
      }
    }
  }, []);

  const clearSession = useCallback(async () => {
    try {
      await fetch('/api/v1/auth/logout', {
        method: 'POST',
        headers: {
          'X-Requested-With': 'PropertyBook',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        credentials: 'same-origin',
      });
    } catch {
      // ignore network error; clear local state anyway
    }
    setUser(null);
    setAccessToken(null);
  }, [accessToken]);

  // Load saved local preferences + hydrate real server session
  useEffect(() => {
    try {
      const savedLocale = localStorage.getItem('pb_locale') as Locale | null;
      if (savedLocale && ['en', 'si', 'ta'].includes(savedLocale)) setLocaleState(savedLocale);
      const s = localStorage.getItem('pb_saved');
      if (s) setSavedIds(JSON.parse(s));
      const l = localStorage.getItem('pb_liked');
      if (l) setLikedIds(JSON.parse(l));
      const f = localStorage.getItem('pb_followed');
      if (f) setFollowedSlugs(JSON.parse(f));
    } catch {
      // ignore storage errors
    }

    let active = true;
    fetch('/api/v1/auth/me', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { user?: AuthUser };
        if (data.user) return { user: data.user, token: null as string | null };
        // Cookie expired or missing — try rotating the refresh cookie once.
        const refRes = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          headers: { 'X-Requested-With': 'PropertyBook' },
          credentials: 'same-origin',
        });
        if (!refRes.ok) return null;
        const refData = (await refRes.json()) as { user?: AuthUser; access_token?: string };
        return refData.user ? { user: refData.user, token: refData.access_token || null } : null;
      })
      .then((sess) => {
        if (!active) return;
        if (sess?.user) {
          setSession(sess.user, sess.token ?? undefined);
        }
      })
      .catch(() => {
        // guest fallback
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, [setSession]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const [merge,setMerge]=useState(false);
  const [saving,setSaving]=useState(false);
  const guest=useCallback((key:string):string[]=>{
    try{const values=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(values)?values.filter(x=>typeof x==='string'):[]}catch{return []}
  },[]);
  const sync=async(kind:string,key:string,on:boolean)=>{
    const response=await fetch('/api/v1/account/library',{method:'PATCH',headers:{'Content-Type':'application/json','X-Requested-With':'PropertyBook'},body:JSON.stringify({kind,key,on})});
    if(!response.ok)throw Error();
  };
  useEffect(()=>{
    if(authLoading)return;
    let active=true;
    setMerge(false);
    const sets=[guest('pb_saved'),guest('pb_liked'),guest('pb_followed')];
    setSavedIds(user?[]:sets[0]);setLikedIds(user?[]:sets[1]);setFollowedSlugs(user?[]:sets[2]);
    if(user)fetch('/api/v1/account/library',{cache:'no-store'}).then(async r=>{
      if(!r.ok)throw Error();
      const data=await r.json();
      if(!active)return;
      setSavedIds(data.saves);setLikedIds(data.likes);setFollowedSlugs(data.follows);
      setMerge(sets.some(s=>s.length>0));
    }).catch(()=>{if(active)showToast('Could not load your saved items')});
    return ()=>{active=false};
  },[authLoading,user?.id,guest,showToast]);
  const toggle=async(kind:string,key:string,values:string[],set:(a:string[])=>void,storage:string)=>{
    if(saving||authLoading)return;
    const on=!values.includes(key);
    const next=on?[...values,key]:values.filter(v=>v!==key);
    setSaving(true);
    try{
      if(user)await sync(kind,key,on);else localStorage.setItem(storage,JSON.stringify(next));
      set(next);
      showToast(on?'Added to '+kind:'Removed from '+kind);
    }catch{showToast('Could not update. Try again.')}finally{setSaving(false)}
  };
  const toggleSaved=(key:string)=>toggle('saves',key,savedIds,setSavedIds,'pb_saved');
  const toggleLiked=(key:string)=>toggle('likes',key,likedIds,setLikedIds,'pb_liked');
  const toggleFollow=(key:string)=>toggle('follows',key,followedSlugs,setFollowedSlugs,'pb_followed');

  return (
    <AppStateContext.Provider
      value={{
        locale,
        setLocale,
        t: getMessages(locale),
        savedIds,
        toggleSaved,
        likedIds,
        toggleLiked,
        followedSlugs,
        toggleFollow,
        user,
        authLoading,
        accessToken,
        setSession,
        clearSession,
        toast,
        showToast,
      }}
    >
      {merge&&user&&<div className="notice notice-info">
        Add this device’s guest saves, likes and follows to your account?
        <button disabled={saving} className="btn btn-sm" onClick={async()=>{
          setSaving(true);
          try{
            for(const [kind,store] of [['saves','pb_saved'],['likes','pb_liked'],['follows','pb_followed']])
              for(const key of guest(store))await sync(kind,key,true);
            for(const store of ['pb_saved','pb_liked','pb_followed'])localStorage.removeItem(store);
            window.location.reload();
          }catch{showToast('Some items could not be added. Retry later.')}finally{setSaving(false)}
        }}>Add items</button>
        <button className="btn btn-sm" onClick={()=>setMerge(false)}>Keep separate</button>
      </div>}
      {children}
      {toast && (
        <div role="status" aria-live="polite" className="toast">
          {toast}
        </div>
      )}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
