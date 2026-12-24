'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAppState } from './AppState';
import { IconBack, IconShieldCheck } from './Icons';

type QueueTab =
  | 'listings'
  | 'user_verif'
  | 'prop_verif'
  | 'business'
  | 'reports'
  | 'deletions'
  | 'team'
  | 'audit'
  | 'platform';

interface AdminQueuesPayload {
  platform_mode: 'FREE' | 'PAID';
  staff_role?: string;
  assigned_districts?: string[];
  listings: Array<{ id: string; public_code: string; title: string; district_id: string; status: string; created_at: string }>;
  user_verif: Array<{ id: string; profile_id: string; assigned_district_id: string | null; status: string; external_method: string | null; minimal_note: string | null }>;
  prop_verif: Array<{ id: string; listing_id: string; district_id: string; status: string; evidence_types: string[]; minimal_note: string | null }>;
  business: Array<{ id: string; trading_name: string; business_type: string; registration_no_normalized: string | null; district_id: string | null; status: string }>;
  reports: Array<{ id: string; target_type: string; target_id: string; district_id: string | null; reason: string; credible: boolean; status: string }>;
  deletions: Array<{ id: string; receipt_code: string; source: string; status: string; due_at: string }>;
}

interface TeamMember {
  id: string;
  display_name: string;
  phone_e164: string;
  email: string | null;
  staff_role: string;
  active: boolean;
  mfa_enabled: boolean;
  districts: string[];
  permissions: string[];
}

interface AuditEntry {
  id: number;
  action: string;
  object_type: string;
  object_id: string | null;
  district_id: string | null;
  reason: string | null;
  created_at: string;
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
  const { user, authLoading, showToast } = useAppState();
  const [tab, setTab] = useState<QueueTab>('listings');
  const [districtScope, setDistrictScope] = useState<string>('all');
  const [queues, setQueues] = useState<AdminQueuesPayload>({ ...EMPTY_QUEUES, platform_mode: platformMode });
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isSuper = user?.staff_role === 'super_admin';
  const isCentral = user?.staff_role === 'super_admin' || user?.staff_role === 'central_admin';

  const loadQueues = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/queues?district=${encodeURIComponent(districtScope)}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || data.error || 'Access denied');
      setQueues(data as AdminQueuesPayload);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [districtScope]);

  const loadTeam = useCallback(async () => {
    if (!isSuper) return;
    const res = await fetch('/api/v1/admin/team', { cache: 'no-store', credentials: 'same-origin' });
    if (res.ok) {
      const data = await res.json();
      setTeam(data.team || []);
    }
  }, [isSuper]);

  const loadAudit = useCallback(async () => {
    const res = await fetch('/api/v1/admin/audit', { cache: 'no-store', credentials: 'same-origin' });
    if (res.ok) {
      const data = await res.json();
      setAuditLogs(data.logs || []);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user?.staff_role) {
      if (!authLoading) setLoading(false);
      return;
    }
    void loadQueues();
    if (user.staff_role === 'super_admin') void loadTeam();
    void loadAudit();
  }, [authLoading, user, loadQueues, loadTeam, loadAudit]);

  const act = async (
    queue: 'listings' | 'user_verif' | 'prop_verif' | 'business' | 'reports',
    id: string,
    decision: string
  ) => {
    try {
      const res = await fetch('/api/v1/admin/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'PropertyBook' },
        credentials: 'same-origin',
        body: JSON.stringify({ queue, id, decision }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.message || data.error || 'Action denied');
        return;
      }
      showToast(`Updated: ${data.status}`);
      void loadQueues();
      void loadAudit();
    } catch {
      showToast('Network error');
    }
  };

  const toggleDistrict = async (staffId: string, districtId: string, hasIt: boolean) => {
    const res = await fetch('/api/v1/admin/team', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'PropertyBook' },
      credentials: 'same-origin',
      body: JSON.stringify({
        action: hasIt ? 'remove_district' : 'assign_district',
        staff_id: staffId,
        district_id: districtId,
      }),
    });
    if (res.ok) {
      showToast(`${hasIt ? 'Removed' : 'Assigned'} ${districtId}`);
      void loadTeam();
      void loadAudit();
    } else {
      showToast('Could not update district');
    }
  };

  if (!authLoading && (!user || !user.staff_role)) {
    return (
      <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
        <header className="topbar">
          <Link href="/" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
            <IconBack size={22} />
          </Link>
          <span className="logo">Property Book</span>
        </header>
        <main className="pb-narrow page-pad col gap-4">
          <div className="card pad col gap-3">
            <h1 className="md bold">Staff access required</h1>
            <p className="sm muted">
              The operations console is restricted to authenticated staff accounts with an active role and district assignment.
            </p>
            <Link href="/auth?next=/admin" className="btn btn-primary btn-block">Sign in with staff account</Link>
          </div>
        </main>
      </div>
    );
  }

  const allNavItems: Array<{ id: QueueTab; label: string; show: boolean }> = [
    { id: 'listings', label: 'Listing review queue', show: isCentral || user?.staff_role === 'area_admin' },
    { id: 'user_verif', label: 'User verification (blue)', show: isCentral || user?.staff_role === 'area_admin' },
    { id: 'prop_verif', label: 'Property verification (green)', show: isCentral || user?.staff_role === 'area_admin' },
    { id: 'business', label: 'Business enrollment', show: isCentral || user?.staff_role === 'area_admin' },
    { id: 'reports', label: 'Abuse reports', show: isCentral || user?.staff_role === 'area_admin' || user?.staff_role === 'support' },
    { id: 'deletions', label: 'Deletion queue', show: isCentral || user?.staff_role === 'support' },
    { id: 'team', label: 'Team & districts', show: isSuper },
    { id: 'audit', label: 'Audit log', show: true },
    { id: 'platform', label: 'Mode & FREE lock', show: true },
  ];
  const navItems = allNavItems.filter((n) => n.show);

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="logo">Property Book</span>
        <span className="tag tag-promoted">{user?.staff_role?.replace('_', ' ') || 'Staff'}</span>
        <div className="grow" />
        {isCentral ? (
          <select
            className="field"
            style={{ width: 'auto', height: 36 }}
            aria-label="District scope"
            value={districtScope}
            onChange={(e) => setDistrictScope(e.target.value)}
          >
            <option value="all">Central / Super scope</option>
            <option value="kandy">Kandy</option>
            <option value="colombo">Colombo</option>
          </select>
        ) : user?.staff_role === 'area_admin' ? (
          <span className="xs muted">
            Scope: {(user.assigned_districts || []).join(', ') || 'none'}
          </span>
        ) : null}
      </header>

      <div className="pb-admin-shell">
        <aside className="pb-admin-side">
          {navItems.map((n) => (
            <button
              key={n.id}
              type="button"
              className={`sidenav-item ${tab === n.id ? 'on' : ''}`}
              style={{ border: 0, background: tab === n.id ? undefined : 'transparent', textAlign: 'left', width: '100%' }}
              onClick={() => setTab(n.id)}
            >
              {n.label}
            </button>
          ))}
        </aside>

        <main className="grow page-pad col gap-4">
          <div className="chip-scroll pb-mobile-flex">
            {navItems.map((n) => (
              <button key={n.id} type="button" className={`chip ${tab === n.id ? 'on' : ''}`} onClick={() => setTab(n.id)}>
                {n.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="notice notice-danger">
              <span><strong>Access / DB error:</strong> {error}</span>
            </div>
          )}

          <div className="stat-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
            <div className="card stat"><span className="xs muted">Platform mode</span><span className="stat-n" style={{ color: 'var(--c-success)' }}>{queues.platform_mode}</span></div>
            <div className="card stat"><span className="xs muted">Pending listings</span><span className="stat-n">{loading ? '…' : queues.listings.length}</span></div>
            <div className="card stat"><span className="xs muted">Identity queue</span><span className="stat-n">{loading ? '…' : queues.user_verif.length}</span></div>
            <div className="card stat"><span className="xs muted">Audit events</span><span className="stat-n">{auditLogs.length}</span></div>
          </div>

          {tab === 'platform' && (
            <div className="card pad col gap-3">
              <div className="row gap-2">
                <IconShieldCheck size={18} />
                <h1 className="md bold">Master Platform Mode Control (Super Admin Only)</h1>
              </div>
              <div className="notice notice-success">
                <span>
                  <strong>FREE mode is enforced server-side.</strong> All commercial routes (<code>/api/v1/catalog</code>, <code>/api/v1/checkout</code>, <code>/api/v1/membership</code>, <code>/api/v1/promotions</code>, <code>/api/v1/promotions/start</code>) return 404.
                </span>
              </div>
              <p className="sm muted">
                Your role: <strong>{user?.staff_role}</strong>. Granular permissions: <code>{isSuper ? '*' : (user?.admin_permissions || []).join(', ') || 'none'}</code>.
              </p>
            </div>
          )}

          {tab === 'team' && isSuper && (
            <div className="card tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Staff Member</th>
                    <th>Role</th>
                    <th>Districts (DB scope)</th>
                    <th>Permissions</th>
                  </tr>
                </thead>
                <tbody>
                  {team.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <div className="bold">{m.display_name}</div>
                        <div className="xs muted">{m.phone_e164 || m.email}</div>
                      </td>
                      <td><span className="tag tag-promoted">{m.staff_role}</span></td>
                      <td>
                        <div className="row gap-1 wrap">
                          {['kandy', 'colombo'].map((d) => {
                            const has = m.districts.includes(d);
                            return (
                              <button
                                key={d}
                                type="button"
                                className={`chip ${has ? 'on' : ''}`}
                                style={{ height: 28, fontSize: 12 }}
                                onClick={() => toggleDistrict(m.id, d, has)}
                              >
                                {d}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="xs muted">{m.staff_role === 'super_admin' ? 'All (*)' : m.permissions.join(', ') || 'none'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'audit' && (
            <div className="card tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Action</th>
                    <th>Object</th>
                    <th>District</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.length === 0 && (
                    <tr><td colSpan={4} className="muted">No audit events recorded yet.</td></tr>
                  )}
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="xs muted">{new Date(log.created_at).toLocaleString('en-LK')}</td>
                      <td className="bold sm">{log.action}</td>
                      <td className="xs muted">{log.object_type} {log.object_id ? `(${log.object_id.slice(0, 8)})` : ''}</td>
                      <td className="xs muted">{log.district_id || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab !== 'platform' && tab !== 'team' && tab !== 'audit' && (
            <div className="card tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>ID / Code</th>
                    <th>Item</th>
                    <th>Scope / Details</th>
                    <th>Status / Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr><td colSpan={4} className="muted">Loading scoped queues from Supabase...</td></tr>
                  )}

                  {!loading && tab === 'listings' && queues.listings.length === 0 && (
                    <tr><td colSpan={4} className="muted">No pending listings in your scope.</td></tr>
                  )}
                  {!loading && tab === 'listings' && queues.listings.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.public_code}</td>
                      <td>{r.title}</td>
                      <td className="muted">{r.district_id}</td>
                      <td>
                        <div className="row gap-2 wrap">
                          <span className="tag tag-pending">{r.status}</span>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => act('listings', r.id, 'approve')}>Approve</button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => act('listings', r.id, 'reject')}>Reject</button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {!loading && tab === 'user_verif' && queues.user_verif.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.id.slice(0, 8)}</td>
                      <td>{r.minimal_note || r.profile_id.slice(0, 8)}</td>
                      <td className="muted">{r.assigned_district_id || 'central'} · {r.external_method || 'pending'}</td>
                      <td>
                        <div className="row gap-2 wrap">
                          <span className="tag tag-pending">{r.status}</span>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => act('user_verif', r.id, 'verify')}>Verify</button>
                          <button type="button" className="btn btn-sm" onClick={() => act('user_verif', r.id, 'info_required')}>Info</button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => act('user_verif', r.id, 'reject')}>Reject</button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {!loading && tab === 'prop_verif' && queues.prop_verif.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.id.slice(0, 8)}</td>
                      <td>{r.minimal_note || r.listing_id.slice(0, 8)}</td>
                      <td className="muted">{r.district_id} · {(r.evidence_types || []).join(', ')}</td>
                      <td>
                        <div className="row gap-2 wrap">
                          <span className="tag tag-pending">{r.status}</span>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => act('prop_verif', r.id, 'verify')}>Verify</button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => act('prop_verif', r.id, 'reject')}>Reject</button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {!loading && tab === 'business' && queues.business.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.registration_no_normalized || r.id.slice(0, 8)}</td>
                      <td>{r.trading_name}</td>
                      <td className="muted">{r.business_type} · {r.district_id || '—'}</td>
                      <td>
                        <div className="row gap-2 wrap">
                          <span className="tag tag-pending">{r.status}</span>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => act('business', r.id, 'approve')}>Approve</button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => act('business', r.id, 'reject')}>Reject</button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {!loading && tab === 'reports' && queues.reports.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.id.slice(0, 8)}</td>
                      <td>{r.target_type} · {r.reason}</td>
                      <td className="muted">{r.district_id || '—'} · {r.credible ? 'credible' : 'review'}</td>
                      <td>
                        <div className="row gap-2 wrap">
                          <span className="tag tag-rejected">{r.status}</span>
                          {r.status === 'open' && (
                            <>
                              <button type="button" className="btn btn-sm" onClick={() => act('reports', r.id, 'dismiss')}>Dismiss</button>
                              <button type="button" className="btn btn-sm btn-danger" onClick={() => act('reports', r.id, 'uphold')}>Uphold</button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}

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
        </main>
      </div>
    </div>
  );
}
