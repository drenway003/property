'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { IconBack, IconShieldCheck } from './Icons';

type QueueTab = 'listings' | 'user_verif' | 'prop_verif' | 'business' | 'reports' | 'deletions' | 'platform';

interface AdminQueuesPayload {
  platform_mode: 'FREE' | 'PAID';
  listings: Array<{ id: string; public_code: string; title: string; district_id: string; status: string; created_at: string }>;
  user_verif: Array<{ id: string; profile_id: string; assigned_district_id: string | null; status: string; external_method: string | null; minimal_note: string | null }>;
  prop_verif: Array<{ id: string; listing_id: string; district_id: string; status: string; evidence_types: string[]; minimal_note: string | null }>;
  business: Array<{ id: string; trading_name: string; business_type: string; registration_no_normalized: string | null; district_id: string | null; status: string }>;
  reports: Array<{ id: string; target_type: string; target_id: string; district_id: string | null; reason: string; credible: boolean; status: string }>;
  deletions: Array<{ id: string; receipt_code: string; source: string; status: string; due_at: string }>;
}

const EMPTY_QUEUES: AdminQueuesPayload = {
  platform_mode: 'FREE',
  listings: [],
  user_verif: [],
  prop_verif: [],
  business: [],
  reports: [],
  deletions: [],
};

export function AdminConsoleClient({ platformMode }: { platformMode: 'FREE' | 'PAID' }) {
  const [tab, setTab] = useState<QueueTab>('listings');
  const [districtScope, setDistrictScope] = useState<'all' | 'kandy' | 'colombo'>('all');
  const [queues, setQueues] = useState<AdminQueuesPayload>({ ...EMPTY_QUEUES, platform_mode: platformMode });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/v1/admin/queues?district=${encodeURIComponent(districtScope)}`, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || data.error || 'Failed to load live queues');
        return data as AdminQueuesPayload;
      })
      .then((data) => {
        if (active) setQueues(data);
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [districtScope]);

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
        <span className="tag tag-promoted">Staff console (live DB)</span>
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
          <div className="chip-scroll pb-mobile-flex">
            {navItems.map(([id, label]) => (
              <button key={id} type="button" className={`chip ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>

          {error && (
            <div className="notice notice-danger">
              <span>
                <strong>Database error:</strong> {error}.{' '}
                {/fetch failed|enotfound|econnrefused|etimedout/i.test(error) ? (
                  <>Check that <code>SUPABASE_URL</code> is reachable and outbound HTTPS to Supabase is allowed.</>
                ) : (
                  <>Run <code>db/seeds/0003_grants_and_all_demo_data.sql</code> in Supabase SQL Editor.</>
                )}
              </span>
            </div>
          )}

          <div className="stat-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
            <div className="card stat"><span className="xs muted">Platform mode</span><span className="stat-n" style={{ color: 'var(--c-success)' }}>{queues.platform_mode}</span></div>
            <div className="card stat"><span className="xs muted">Pending listings</span><span className="stat-n">{loading ? '…' : queues.listings.length}</span></div>
            <div className="card stat"><span className="xs muted">Identity queue</span><span className="stat-n">{loading ? '…' : queues.user_verif.length}</span></div>
            <div className="card stat"><span className="xs muted">Active deletions</span><span className="stat-n">{loading ? '…' : queues.deletions.length}</span></div>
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
                    <th>ID / Code</th>
                    <th>Item</th>
                    <th>Scope / Details</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr><td colSpan={4} className="muted">Loading live records from Supabase...</td></tr>
                  )}

                  {!loading && tab === 'listings' && queues.listings.length === 0 && (
                    <tr><td colSpan={4} className="muted">No pending listings in this scope.</td></tr>
                  )}
                  {!loading && tab === 'listings' && queues.listings.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.public_code}</td>
                      <td>{r.title}</td>
                      <td className="muted">{r.district_id}</td>
                      <td><span className="tag tag-pending">{r.status}</span></td>
                    </tr>
                  ))}

                  {!loading && tab === 'user_verif' && queues.user_verif.length === 0 && (
                    <tr><td colSpan={4} className="muted">No user verification requests in this scope.</td></tr>
                  )}
                  {!loading && tab === 'user_verif' && queues.user_verif.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.id.slice(0, 8)}</td>
                      <td>{r.minimal_note || r.profile_id.slice(0, 8)}</td>
                      <td className="muted">{r.assigned_district_id || 'central'} · {r.external_method || 'pending'}</td>
                      <td><span className="tag tag-pending">{r.status}</span></td>
                    </tr>
                  ))}

                  {!loading && tab === 'prop_verif' && queues.prop_verif.length === 0 && (
                    <tr><td colSpan={4} className="muted">No property verification requests in this scope.</td></tr>
                  )}
                  {!loading && tab === 'prop_verif' && queues.prop_verif.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.id.slice(0, 8)}</td>
                      <td>{r.minimal_note || r.listing_id.slice(0, 8)}</td>
                      <td className="muted">{r.district_id} · {(r.evidence_types || []).join(', ')}</td>
                      <td><span className="tag tag-pending">{r.status}</span></td>
                    </tr>
                  ))}

                  {!loading && tab === 'business' && queues.business.length === 0 && (
                    <tr><td colSpan={4} className="muted">No business profiles in this scope.</td></tr>
                  )}
                  {!loading && tab === 'business' && queues.business.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.registration_no_normalized || r.id.slice(0, 8)}</td>
                      <td>{r.trading_name}</td>
                      <td className="muted">{r.business_type} · {r.district_id || '—'}</td>
                      <td><span className="tag tag-pending">{r.status}</span></td>
                    </tr>
                  ))}

                  {!loading && tab === 'reports' && queues.reports.length === 0 && (
                    <tr><td colSpan={4} className="muted">No abuse reports in this scope.</td></tr>
                  )}
                  {!loading && tab === 'reports' && queues.reports.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.id.slice(0, 8)}</td>
                      <td>{r.target_type} · {r.reason}</td>
                      <td className="muted">{r.district_id || '—'} · {r.credible ? 'credible' : 'review'}</td>
                      <td><span className="tag tag-rejected">{r.status}</span></td>
                    </tr>
                  ))}

                  {!loading && tab === 'deletions' && queues.deletions.length === 0 && (
                    <tr><td colSpan={4} className="muted">No deletion requests found.</td></tr>
                  )}
                  {!loading && tab === 'deletions' && queues.deletions.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.receipt_code}</td>
                      <td>Source: {r.source}</td>
                      <td className="muted">Due: {new Date(r.due_at).toLocaleDateString('en-LK')}</td>
                      <td><span className="tag tag-active">{r.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="notice notice-info">
            <span>
              All queues above read live from Supabase PostgreSQL (<code>/api/v1/admin/queues</code>) with zero hardcoded mock data. Production enforces staff MFA, 30-minute idle timeout, append-only audit logs, and district RLS.
            </span>
          </div>
        </main>
      </div>
    </div>
  );
}
