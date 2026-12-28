import Link from 'next/link';
import { IconBack } from '@/components/Icons';

export default function HelpPage() {
  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/profile" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <h1 className="grow bold md">Help &amp; support</h1>
      </header>
      <main className="pb-narrow page-pad col gap-4">
        <div className="menu">
          <Link className="menu-row go" href="/notifications">Notifications and support</Link>
          <Link href="/safety" className="menu-row go">
            <div className="grow">
              <span>Safety guidelines</span>
              <span className="sub">How to avoid scams and verify owners</span>
            </div>
          </Link>
          <Link href="/privacy" className="menu-row go">
            <div className="grow">
              <span>Privacy &amp; data retention</span>
              <span className="sub">How we protect your NIC and phone number</span>
            </div>
          </Link>
          <Link href="/account/delete/status" className="menu-row go">
            <div className="grow">
              <span>Check account deletion status</span>
              <span className="sub">Track using your DEL-XXXXXXXX receipt code</span>
            </div>
          </Link>
          <Link href="/terms" className="menu-row go">
            <div className="grow">
              <span>Terms of Use</span>
              <span className="sub">Marketplace rules and disclosures</span>
            </div>
          </Link>
        </div>
      </main>
    </div>
  );
}
