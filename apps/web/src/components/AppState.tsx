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

  const toggleSaved = (id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem('pb_saved', JSON.stringify(next));
      } catch {}
      showToast(prev.includes(id) ? 'Removed from Saved' : 'Saved to your list');
      return next;
    });
  };

  const toggleLiked = (id: string) => {
    setLikedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem('pb_liked', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const toggleFollow = (slug: string) => {
    setFollowedSlugs((prev) => {
      const next = prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug];
      try {
        localStorage.setItem('pb_followed', JSON.stringify(next));
      } catch {}
      showToast(prev.includes(slug) ? 'Unfollowed advertiser' : 'Following advertiser');
      return next;
    });
  };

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
