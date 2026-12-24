import Link from 'next/link';
import { IconBack } from '@/components/Icons';

export default function TermsPage() {
  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/settings" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <h1 className="grow bold md">Terms of Use</h1>
      </header>
      <main className="pb-narrow page-pad col gap-4">
        <div className="card pad col gap-2">
          <h2 className="md bold">Draft terms (legal review pending)</h2>
          <p className="sm muted">
            Property Book connects property seekers and advertisers across Sri Lanka. Final terms must be reviewed by Sri Lankan counsel before public production launch.
          </p>
        </div>
        <div className="card pad col gap-2">
          <h2 className="sm bold">Marketplace rules</h2>
          <p className="sm muted">• Property Book does not hold rent, deposits, or purchase money and does not act as an escrow.</p>
          <p className="sm muted">• Browsing, searching, calling, and WhatsApp contact remain free without compulsory registration.</p>
          <p className="sm muted">• Every public listing requires moderation approval. Verification badges confirm checks only and cannot be purchased.</p>
          <p className="sm muted">• Advertisers must post genuine, accurate, authorized properties only.</p>
        </div>
      </main>
    </div>
  );
}
