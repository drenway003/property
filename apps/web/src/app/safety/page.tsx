import {LocalLabel} from '@/components/LocalLabel';
import Link from 'next/link';
import { IconBack, IconShieldCheck, IconWarning } from '@/components/Icons';

export default function SafetyPage() {
  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="grow bold"><LocalLabel text={"Safety guidelines"}/></span>
      </header>
      <main className="pb-narrow page-pad col gap-4">
        <div className="notice">
          <IconWarning size={18} />
          <span><LocalLabel text={"Never pay rent, deposits, or booking fees before visiting the property and meeting the owner."}/></span>
        </div>
        <div className="card pad col gap-3">
          <h1 className="md bold"><LocalLabel text={"Understanding our badges"}/></h1>
          <div className="row gap-2"><span className="badge badge-adv"><IconShieldCheck size={14} /> <LocalLabel text={"Blue badge"}/></span><span className="sm"><LocalLabel text={"Identity ownership checked externally by an admin."}/></span></div>
          <div className="row gap-2"><span className="badge badge-prop"><IconShieldCheck size={14} /> <LocalLabel text={"Green badge"}/></span><span className="sm"><LocalLabel text={"Optional property proof checked for this listing version. Not a title guarantee or valuation."}/></span></div>
        </div>
        <div className="card pad col gap-2">
          <h2 className="md bold"><LocalLabel text={"Checklist before paying"}/></h2>
          <p className="sm muted"><LocalLabel text={"• Visit in daylight and bring a friend or family member when possible."}/></p>
          <p className="sm muted"><LocalLabel text={"• Ask to inspect the deed or written authorization to rent/sell."}/></p>
          <p className="sm muted"><LocalLabel text={"• Property Book never acts as an escrow or collects rent/deposits."}/></p>
          <p className="sm muted"><LocalLabel text={"• Report suspicious requests immediately from the listing page."}/></p>
        </div>
      </main>
    </div>
  );
}
