import Link from 'next/link';
import { IconBack } from '@/components/Icons';

export default function PrivacyPage() {
  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="grow bold">Privacy &amp; data retention</span>
      </header>
      <main className="pb-narrow page-pad col gap-4">
        <div className="card pad col gap-2">
          <h1 className="md bold">Draft privacy overview (legal review pending)</h1>
          <p className="sm muted">
            Final legal copy must be reviewed by Sri Lankan PDPA counsel before public production launch.
          </p>
        </div>
        <div className="card pad col gap-3">
          <h2 className="sm bold">What we collect</h2>
          <p className="sm muted">• Basic account: name, verified Sri Lankan mobile number, language, optional email.</p>
          <p className="sm muted">• First post / verification: legal name, DOB, and NIC validated via keyed HMAC fingerprint (never shown publicly, no permanent ID photos).</p>
          <p className="sm muted">• Public listings show approximate area only; phone is revealed only on explicit Call/WhatsApp tap.</p>
        </div>
        <div className="card pad col gap-3">
          <h2 className="sm bold">Your deletion rights</h2>
          <p className="sm muted">
            You can permanently delete your account inside the app or directly on the public website. Public content is removed immediately and queued data is purged within the proposed 30-day SLA.
          </p>
          <Link href="/account/delete" className="btn btn-danger btn-block">
            Request permanent account deletion
          </Link>
        </div>
      </main>
    </div>
  );
}
