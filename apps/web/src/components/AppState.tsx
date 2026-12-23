'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { getMessages, type Locale, type Messages } from '@property-book/i18n';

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
  demoUser: { name: string; phone: string; verified: boolean; business: boolean } | null;
  setDemoUser: (u: { name: string; phone: string; verified: boolean; business: boolean } | null) => void;
  toast: string | null;
  showToast: (msg: string) => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en');
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [followedSlugs, setFollowedSlugs] = useState<string[]>([]);
  const [demoUser, setDemoUserState] = useState<{ name: string; phone: string; verified: boolean; business: boolean } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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
      const u = localStorage.getItem('pb_demo_user');
      if (u) setDemoUserState(JSON.parse(u));
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = (l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem('pb_locale', l);
    } catch {}
  };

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

  const setDemoUser = (u: { name: string; phone: string; verified: boolean; business: boolean } | null) => {
    setDemoUserState(u);
    try {
      if (u) localStorage.setItem('pb_demo_user', JSON.stringify(u));
      else localStorage.removeItem('pb_demo_user');
    } catch {}
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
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
        demoUser,
        setDemoUser,
        toast,
        showToast,
      }}
    >
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            bottom: 80,
            left: '50%',
            transform: 'translateX(-50%)',
            background: '#1B1F24',
            color: '#FFFFFF',
            padding: '10px 18px',
            borderRadius: 999,
            fontSize: 13,
            fontWeight: 600,
            zIndex: 80,
            boxShadow: 'var(--shadow-card)',
            whiteSpace: 'nowrap',
          }}
        >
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
