'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { IconBack, IconShieldCheck } from './Icons';

type QueueTab = 'listings' | 'user_verif' | 'prop_verif' | 'business' | 'reports' | 'deletions' | 'platform';

const MOCK_QUEUES = {
  listings: [
    { id: 'LST-401', title: '2BR House in Katugastota', district: 'Kandy', age: '3h', status: 'pending' },
    { id: 'LST-402', title: 'Bed space near Havelock Town', district: 'Colombo', age: '7h', status: 'pending' },
  ],
  user_verif: [
    { id: 'UV-112', name: 'Sample Owner A', district: 'Kandy', method: 'External phone call', masked: '****56789V', status: 'pending' },
    { id: 'UV-113', name: 'Sample Agent B', district: 'Colombo', method: 'External video', masked: '********3412', status: 'info_required' },
  ],
  prop_verif: [
    { id: 'PV-088', title: 'Modern 3BR House (Rev 1)', district: 'Kandy', evidence: 'Deed + Utility', status: 'pending' },
  ],
  business: [
    { id: 'BZ-014', name: 'Lanka Homes Demo', type: 'registered_company', br: 'PV-DEMO-001', status: 'under_review' },
  ],
  reports: [
    { id: 'RP-201', target: 'PB-KND902', reason: 'Wrong price', district: 'Kandy', credible: 2, status: 'open' },
  ],
  deletions: [
    { id: 'DEL-8A2C', source: 'web_public', sla: '29 days left', status: 'access_revoked' },
  ],
};

export function AdminConsoleClient({ platformMode }: { platformMode: 'FREE' | 'PAID' }) {
  const [tab, setTab] = useState<QueueTab>('listings');
  const [districtScope, setDistrictScope] = useState<'all' | 'kandy' | 'colombo'>('all');

  const navItems: Array<[QueueTab, string]> = [
    ['listings', 'Listing review queue'],
    ['user_verif', 'User verification (blue)'],
    ['prop_verif', 'Property verification (green)'],
    ['business', 'Business enrollment'],
    ['reports', 'Abuse reports'],
    ['deletions', 'Deletion queue'],
    ['platform', 'Mode & FREE lock'],
  ];

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="logo">Property Book</span>
        <span className="tag tag-promoted">Staff console (demo)</span>
        <div className="grow" />
        <select
          className="field"
          style={{ width: 'auto', height: 36 }}
          aria-label="District scope"
          value={districtScope}
          onChange={(e) => setDistrictScope(e.target.value as typeof districtScope)}
        >
          <option value="all">Central / Super scope</option>
          <option value="kandy">Area scope: Kandy</option>
          <option value="colombo">Area scope: Colombo</option>
        </select>
      </header>

      <div className="pb-admin-shell">
        <aside className="pb-admin-side">
          {navItems.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`sidenav-item ${tab === id ? 'on' : ''}`}
              style={{ border: 0, background: tab === id ? undefined : 'transparent', textAlign: 'left', width: '100%' }}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </aside>

        <main className="grow page-pad col gap-4">
          {/* Mobile tab chips */}
          <div className="chip-scroll pb-mobile-flex">
            {navItems.map(([id, label]) => (
              <button key={id} type="button" className={`chip ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>

          <div className="stat-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
            <div className="card stat"><span className="xs muted">Platform mode</span><span className="stat-n" style={{ color: 'var(--c-success)' }}>{platformMode}</span></div>
            <div className="card stat"><span className="xs muted">Pending listings</span><span className="stat-n">{MOCK_QUEUES.listings.length}</span></div>
            <div className="card stat"><span className="xs muted">Identity queue</span><span className="stat-n">{MOCK_QUEUES.user_verif.length}</span></div>
            <div className="card stat"><span className="xs muted">Active deletions</span><span className="stat-n">{MOCK_QUEUES.deletions.length}</span></div>
          </div>

          {tab === 'platform' ? (
            <div className="card pad col gap-3">
              <div className="row gap-2">
                <IconShieldCheck size={18} />
                <h1 className="md bold">Master Platform Mode Control (Super Admin Only)</h1>
              </div>
              <div className="notice notice-success">
                <span>
                  <strong>FREE mode is enforced server-side.</strong> All commercial routes (<code>/api/v1/catalog</code>, <code>/api/v1/checkout</code>, <code>/api/v1/membership</code>, <code>/api/v1/promotions</code>) return 404. No paid plans, prices, or <em>Promoted</em> tags are exposed to customers.
                </span>
              </div>
              <p className="sm muted">
                Switching to PAID mode requires Super Admin MFA step-up, explicit owner approval, legal/tax/store compliance, and audit logging. Never scheduled automatically.
              </p>
            </div>
          ) : (
            <div className="card tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Item</th>
                    <th>Scope / Details</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tab === 'listings' &&
                    MOCK_QUEUES.listings
                      .filter((r) => districtScope === 'all' || r.district.toLowerCase() === districtScope)
                      .map((r) => (
                        <tr key={r.id}>
                          <td className="bold">{r.id}</td>
                          <td>{r.title}</td>
                          <td className="muted">{r.district} · waiting {r.age}</td>
                          <td><span className="tag tag-pending">{r.status}</span></td>
                        </tr>
                      ))}
                  {tab === 'user_verif' &&
                    MOCK_QUEUES.user_verif
                      .filter((r) => districtScope === 'all' || r.district.toLowerCase() === districtScope)
                      .map((r) => (
                        <tr key={r.id}>
                          <td className="bold">{r.id}</td>
                          <td>{r.name} ({r.masked})</td>
                          <td className="muted">{r.district} · {r.method}</td>
                          <td><span className="tag tag-pending">{r.status}</span></td>
                        </tr>
                      ))}
                  {tab === 'prop_verif' &&
                    MOCK_QUEUES.prop_verif.map((r) => (
                      <tr key={r.id}>
                        <td className="bold">{r.id}</td>
                        <td>{r.title}</td>
                        <td className="muted">{r.district} · {r.evidence}</td>
                        <td><span className="tag tag-pending">{r.status}</span></td>
                      </tr>
                    ))}
                  {tab === 'business' &&
                    MOCK_QUEUES.business.map((r) => (
                      <tr key={r.id}>
                        <td className="bold">{r.id}</td>
                        <td>{r.name}</td>
                        <td className="muted">{r.type} · BR {r.br}</td>
                        <td><span className="tag tag-pending">{r.status}</span></td>
                      </tr>
                    ))}
                  {tab === 'reports' &&
                    MOCK_QUEUES.reports.map((r) => (
                      <tr key={r.id}>
                        <td className="bold">{r.id}</td>
                        <td>{r.target} · {r.reason}</td>
                        <td className="muted">{r.district} · {r.credible} credible</td>
                        <td><span className="tag tag-rejected">{r.status}</span></td>
                      </tr>
                    ))}
                  {tab === 'deletions' &&
                    MOCK_QUEUES.deletions.map((r) => (
                      <tr key={r.id}>
                        <td className="bold">{r.id}</td>
                        <td>Source: {r.source}</td>
                        <td className="muted">SLA: {r.sla}</td>
                        <td><span className="tag tag-active">{r.status}</span></td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="notice notice-info">
            <span>
              Production requires staff MFA, 30-minute idle timeout, append-only audit logs, and district RLS enforcement (<code>db/migrations/0006_rls_policies.sql</code>). Conflict-of-interest checks forbid admins from reviewing their own listings.
            </span>
          </div>
        </main>
      </div>
    </div>
  );
}
