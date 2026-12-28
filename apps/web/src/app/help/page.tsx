import {LocalLabel} from '@/components/LocalLabel';
import Link from 'next/link';
import { IconBack } from '@/components/Icons';

export default function HelpPage() {
  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/profile" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <h1 className="grow bold md"><LocalLabel text={"Help & support"}/></h1>
      </header>
      <main className="pb-narrow page-pad col gap-4">
        <div className="menu">
          <Link className="menu-row go" href="/notifications"><LocalLabel text={"Notifications and support"}/></Link>
          <Link href="/safety" className="menu-row go">
            <div className="grow">
              <span><LocalLabel text={"Safety guidelines"}/></span>
              <span className="sub"><LocalLabel text={"How to avoid scams and verify owners"}/></span>
            </div>
          </Link>
          <Link href="/privacy" className="menu-row go">
            <div className="grow">
              <span><LocalLabel text={"Privacy & data retention"}/></span>
              <span className="sub"><LocalLabel text={"How we protect your NIC and phone number"}/></span>
            </div>
          </Link>
          <Link href="/account/delete/status" className="menu-row go">
            <div className="grow">
              <span><LocalLabel text={"Check account deletion status"}/></span>
              <span className="sub"><LocalLabel text={"Track using your DEL-XXXXXXXX receipt code"}/></span>
            </div>
          </Link>
          <Link href="/terms" className="menu-row go">
            <div className="grow">
              <span><LocalLabel text={"Terms of Use"}/></span>
              <span className="sub"><LocalLabel text={"Marketplace rules and disclosures"}/></span>
            </div>
          </Link>
        </div>
      </main>
    </div>
  );
}
