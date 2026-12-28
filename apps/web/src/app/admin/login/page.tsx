import {LocalLabel} from '@/components/LocalLabel';
import Link from 'next/link';
import { IconShieldCheck } from '@/components/Icons';

export const dynamic = 'force-dynamic';

// Staff-only master portal gateway. Zero links to customer login or public signup.
export default function AdminPortalGatewayPage() {
  const portals = [
    {
      title: 'Super Admin Portal',
      href: '/super-admin/login',
      badge: 'Super Admin',
      description: 'Full platform control, Central Admin & Staff account creation, permissions, audit log, and FREE mode lock.',
    },
    {
      title: 'Central Admin Portal',
      href: '/central-admin/login',
      badge: 'Central Admin',
      description: 'All-district verification queues plus create & control Area Admin, Support, and Finance staff accounts.',
    },
    {
      title: 'Area Admin Portal',
      href: '/area-admin/login',
      badge: 'Area Admin',
      description: 'District-scoped listing review, user/property verification, business review, and abuse reports.',
    },
    {
      title: 'Support Agent Portal',
      href: '/support/login',
      badge: 'Support Agent',
      description: 'Abuse reports handling, user safety reviews, and account deletion queue.',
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
        <span className="tag tag-promoted"><LocalLabel text={"Internal Portals"}/></span>
      </header>

      <main className="pb-narrow page-pad col gap-4" style={{ paddingTop: 40 }}>
        <div className="row gap-2">
          <IconShieldCheck size={20} />
          <h1 className="lg bold"><LocalLabel text={"Staff & Admin Portals"}/></h1>
        </div>
        <p className="sm muted">
          <LocalLabel text={"Each role signs in through its own separate portal. Staff accounts are created and managed only by Super Admin or Central Admin — self-registration is disabled."}/>
        </p>

        <div className="col gap-3">
          {portals.map((p) => (
            <Link key={p.href} href={p.href} className="card pad col gap-2" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="row between wrap gap-2">
                <span className="md bold"><LocalLabel text={p.title}/></span>
                <span className="tag tag-promoted"><LocalLabel text={p.badge}/></span>
              </div>
              <p className="sm muted"><LocalLabel text={p.description}/></p>
              <span className="sm bold" style={{ color: 'var(--c-primary)' }}>
                <LocalLabel text="Open login"/> ({p.href}) →
              </span>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
