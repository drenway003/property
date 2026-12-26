import Link from 'next/link';
import { IconShieldCheck } from '@/components/Icons';

export const dynamic = 'force-dynamic';

// Operational staff portal directory (Area Admin, Support, Finance). Zero customer links or signup.
export default function StaffDirectoryPage() {
  const portals = [
    {
      title: 'Area Admin Portal',
      href: '/area-admin/login',
      badge: 'Area Admin',
      description: 'District-scoped listing moderation, verification queues, business review, and abuse reports.',
    },
    {
      title: 'Support Agent Portal',
      href: '/support/login',
      badge: 'Support Agent',
      description: 'Abuse reports handling, safety reviews, and account deletion queue.',
    },
    {
      title: 'Finance Officer Portal',
      href: '/finance/login',
      badge: 'Finance Officer',
      description: 'Read-only audit log inspection and platform FREE mode lock monitoring.',
    },
  ];

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <span className="logo">Property Book</span>
        <span className="tag tag-promoted">Operational Staff</span>
      </header>

      <main className="pb-narrow page-pad col gap-4" style={{ paddingTop: 40 }}>
        <div className="row gap-2">
          <IconShieldCheck size={20} />
          <h1 className="lg bold">Operational Staff Portals</h1>
        </div>
        <p className="sm muted">
          Each operational role uses its own separate portal. Staff accounts are provisioned by Super Admin or Central Admin — self-registration is disabled.
        </p>

        <div className="col gap-3">
          {portals.map((p) => (
            <Link key={p.href} href={p.href} className="card pad col gap-2" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="row between wrap gap-2">
                <span className="md bold">{p.title}</span>
                <span className="tag tag-promoted">{p.badge}</span>
              </div>
              <p className="sm muted">{p.description}</p>
              <span className="sm bold" style={{ color: 'var(--c-primary)' }}>
                Open login ({p.href}) →
              </span>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
