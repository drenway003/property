'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAppState } from './AppState';
import { IconBell, IconBookmark, IconExplore, IconHome, IconPlus, IconSearch, IconUser } from './Icons';

export function TopBar({ showDesktopSearch = true }: { showDesktopSearch?: boolean }) {
  const { t, locale, setLocale, demoUser } = useAppState();
  const pathname = usePathname();

  return (
    <header className="topbar">
      <Link href="/" className="logo">
        {t.brand}
      </Link>

      {showDesktopSearch && (
        <Link
          href="/search"
          className="search grow pb-desktop-only"
          style={{ maxWidth: 460, marginLeft: 20, display: undefined }}
          aria-label={t.searchPlaceholder}
        >
          <IconSearch size={18} />
          <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {t.searchPlaceholder}
          </span>
        </Link>
      )}

      <div className="grow" />

      {/* Compact language toggle (EN / සි / த) */}
      <div className="row gap-1 pb-desktop-only" role="group" aria-label="Language" style={{ marginRight: 4 }}>
        {(['en', 'si', 'ta'] as const).map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => setLocale(l)}
            className={`chip ${locale === l ? 'on' : ''}`}
            style={{ height: 30, padding: '0 10px', fontSize: 12 }}
            aria-pressed={locale === l}
          >
            {l === 'en' ? 'EN' : l === 'si' ? 'සි' : 'த'}
          </button>
        ))}
      </div>

      {/* Mobile icons */}
      <Link href="/search" className="icon-btn pb-mobile-inline-flex" aria-label="Search">
        <IconSearch size={22} />
      </Link>
      <Link href="/saved" className="btn btn-sm pb-desktop-only" style={{ border: 0, background: 'transparent' }}>
        <IconBookmark size={18} />
        {t.navSaved}
      </Link>
      <Link href="/profile#notifications" className="icon-btn" aria-label="Notifications">
        <IconBell size={22} />
      </Link>
      <Link href={demoUser ? '/profile' : '/auth'} className="btn pb-desktop-only" style={{ height: 40, minHeight: 40 }}>
        {demoUser ? demoUser.name.split(' ')[0] : t.logIn}
      </Link>
      <Link href="/profile" className="icon-btn pb-mobile-inline-flex" aria-label={t.navProfile}>
        <IconUser size={22} />
      </Link>
      <Link
        href="/post"
        className={`btn btn-primary pb-desktop-only ${pathname === '/post' ? 'on' : ''}`}
        style={{ height: 40, minHeight: 40 }}
      >
        <IconPlus size={18} />
        {t.postProperty}
      </Link>
    </header>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const { t } = useAppState();
  const isHome = pathname === '/';
  const isExplore = pathname.startsWith('/explore');
  const isSaved = pathname.startsWith('/saved');
  const isProfile = pathname.startsWith('/profile') || pathname.startsWith('/auth') || pathname.startsWith('/account');

  return (
    <nav className="bottom-nav" aria-label="Main">
      <Link href="/" className={`nav-item ${isHome ? 'on' : ''}`}>
        <IconHome size={22} />
        <span>{t.navHome}</span>
      </Link>
      <Link href="/explore" className={`nav-item ${isExplore ? 'on' : ''}`}>
        <IconExplore size={22} />
        <span>{t.navExplore}</span>
      </Link>
      <Link href="/post" className="nav-item" aria-label={t.navPost}>
        <span className="nav-post">
          <IconPlus size={22} />
        </span>
      </Link>
      <Link href="/saved" className={`nav-item ${isSaved ? 'on' : ''}`}>
        <IconBookmark size={22} filled={isSaved} />
        <span>{t.navSaved}</span>
      </Link>
      <Link href="/profile" className={`nav-item ${isProfile ? 'on' : ''}`}>
        <IconUser size={22} />
        <span>{t.navProfile}</span>
      </Link>
    </nav>
  );
}
