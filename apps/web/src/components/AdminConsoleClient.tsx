'use client';
import {LocalLabel} from '@/components/LocalLabel';
import {Summary} from './Terms';
import {StaffControls} from './StaffControls';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { AuthUser, StaffPortal, StaffRole } from '@/lib/auth';
import { useAppState } from './AppState';
import { IconClose, IconShieldCheck } from './Icons';

type QueueTab =
  | 'listings'
  | 'user_verif'
  | 'prop_verif'
  | 'business'
  | 'reports'
  | 'tickets'
  | 'deletions'
  | 'team'
  | 'audit'
  | 'customers'
  | 'platform';

interface AdminQueuesPayload {
  platform_mode: 'FREE' | 'PAID';
  staff_role?: string;
  assigned_districts?: string[];
  listings: Array<{ photo_position?:number;revision_id?:string;previous?:{title:string;description:string;price_minor:number;district_id:string;public_location_label:string;attributes?:any}; id: string; public_code: string; photo_count?:number; title: string; description:string; category_id:string; price_minor:number; public_location_label:string; district_id: string; status: string; created_at: string }>;
  user_verif: Array<{ id: string; profile_id: string; assigned_district_id: string | null; status: string; external_method: string | null; minimal_note: string | null }>;
  prop_verif: Array<{ listings?:{title:string;slug:string}; id: string; listing_id: string; district_id: string; status: string; evidence_types: string[]; minimal_note: string | null }>;
  business: Array<{ id: string; trading_name: string; business_type: string; registration_no_normalized: string | null; district_id: string | null; status: string }>;
  reports: Array<{ id: string; target_type: string; target_id: string; district_id: string | null; reason: string; credible: boolean; status: string }>;
  tickets?:Array<{id:string;subject:string;body:string;category:string;status:string}>;
  deletions: Array<{ id: string; receipt_code: string; source: string; status: string; due_at: string }>;
}

interface TeamMember {
  id: string;
  display_name: string;
  phone_e164: string;
  email: string | null;
  auth_email?: string | null;
  staff_role: StaffRole;
  active: boolean;
  mfa_enabled: boolean;
  districts: string[];
  permissions: string[];
  is_self: boolean;
  can_manage: boolean;
}

interface DistrictOption {
  id: string;
  name_en: string;
}

interface PermissionOption {
  id: string;
  label: string;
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

const ROLE_LABELS: Record<StaffRole, string> = {
  super_admin: 'Super Admin',
  central_admin: 'Central Admin',
  area_admin: 'Area Admin',
  support: 'Support Agent',
  finance: 'Finance Officer',
};

const PORTAL_CONFIG: Record<StaffPortal, { title: string; loginPath: string; homePath: string }> = {
  super_admin: {
    title: 'Super Admin Console',
    loginPath: '/super-admin/login',
    homePath: '/super-admin',
  },
  central_admin: {
    title: 'Central Admin Console',
    loginPath: '/central-admin/login',
    homePath: '/central-admin',
  },
  area_admin: {
    title: 'Area Admin Console',
    loginPath: '/area-admin/login',
    homePath: '/area-admin',
  },
  support: {
    title: 'Support Agent Console',
    loginPath: '/support/login',
    homePath: '/support',
  },
  finance: {
    title: 'Finance Officer Console',
    loginPath: '/finance/login',
    homePath: '/finance',
  },
};

export function AdminConsoleClient({
  platformMode,
  portal,
  devMode = false,
}: {
  platformMode: 'FREE' | 'PAID';
  portal: StaffPortal;
  devMode?: boolean;
}) {
  const router = useRouter();
  const { showToast } = useAppState();
  const portalCfg = PORTAL_CONFIG[portal];

  // Completely isolated from customer AppState.user!
  const [staff, setStaff] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [review,setReview]=useState<{queue:string;id:string;decision:string}|null>(null);
  const [working,setWorking]=useState(false);
  const [tab, setTab] = useState<QueueTab>('listings');
  const [districtScope, setDistrictScope] = useState<string>('all');
  const [queues, setQueues] = useState<AdminQueuesPayload>({ ...EMPTY_QUEUES, platform_mode: platformMode });
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [manageableRoles, setManageableRoles] = useState<StaffRole[]>([]);
  const [availableDistricts, setAvailableDistricts] = useState<DistrictOption[]>([
    { id: 'kandy', name_en: 'Kandy' },
    { id: 'colombo', name_en: 'Colombo' },
  ]);
  const [availablePermissions, setAvailablePermissions] = useState<PermissionOption[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create staff form state
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('area_admin');
  const [newDistricts, setNewDistricts] = useState<string[]>(['kandy']);
  const [newPermissions, setNewPermissions] = useState<string[]>([
    'listings.review',
    'verification.user',
    'verification.property',
    'business.review',
    'reports.manage',
  ]);
  const [teamBusy, setTeamBusy] = useState(false);
  const [teamError, setTeamError] = useState<string | null>(null);

  // Reset password sheet for a managed staff member
  const [resetTarget, setResetTarget] = useState<TeamMember | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);

  // Own password change sheet
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);

  // Hydrate THIS portal's isolated staff session only (never sees other portals or customer session).
  const loadStaffSession = useCallback(async () => {
    setAuthLoading(true);
    try {
      const res = await fetch(`/api/v1/staff/auth/me?portal=${encodeURIComponent(portal)}`, {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { 'X-PB-Portal': portal },
      });
      const data = await res.json().catch(() => ({ staff: null }));
      const nextStaff = (data?.staff || null) as AuthUser | null;
      setStaff(nextStaff);
      if (nextStaff?.staff_role === 'support') setTab('reports');
      else if (nextStaff?.staff_role === 'finance') setTab('audit');
    } catch {
      setStaff(null);
    } finally {
      setAuthLoading(false);
    }
  }, [portal]);

  useEffect(() => {
    void loadStaffSession();
  }, [loadStaffSession]);

  const roleMatchesPortal = Boolean(staff?.staff_role && staff.staff_role === portal);
  const isSuper = staff?.staff_role === 'super_admin';
  const isCentralOrSuper = staff?.staff_role === 'super_admin' || staff?.staff_role === 'central_admin';

  const loadQueues = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/queues?district=${encodeURIComponent(districtScope)}&portal=${encodeURIComponent(portal)}`,
        {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { 'X-PB-Portal': portal },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || data.error || 'Access denied');
      setQueues(data as AdminQueuesPayload);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [districtScope, portal]);

  const loadTeam = useCallback(async () => {
    if (!isCentralOrSuper) return;
    const res = await fetch(`/api/v1/admin/team?portal=${encodeURIComponent(portal)}`, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { 'X-PB-Portal': portal },
    });
    if (res.ok) {
      const data = await res.json();
      setTeam(data.team || []);
      if (Array.isArray(data.manageable_roles)) setManageableRoles(data.manageable_roles);
      if (Array.isArray(data.available_districts) && data.available_districts.length > 0) {
        setAvailableDistricts(data.available_districts);
      }
      if (Array.isArray(data.available_permissions)) {
        setAvailablePermissions(data.available_permissions);
      }
    }
  }, [isCentralOrSuper, portal]);

  const loadAudit = useCallback(async () => {
    const res = await fetch(`/api/v1/admin/audit?portal=${encodeURIComponent(portal)}`, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { 'X-PB-Portal': portal },
    });
    if (res.ok) {
      const data = await res.json();
      setAuditLogs(data.logs || []);
    }
  }, [portal]);

  useEffect(() => {
    if (authLoading || !roleMatchesPortal) {
      if (!authLoading) setLoading(false);
      return;
    }
    void loadQueues();
    if (isCentralOrSuper) void loadTeam();
    void loadAudit();
  }, [authLoading, roleMatchesPortal, isCentralOrSuper, loadQueues, loadTeam, loadAudit]);

  const handleStaffLogout = async () => {
    await fetch('/api/v1/staff/auth/logout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'PropertyBook',
        'X-PB-Portal': portal,
      },
      credentials: 'same-origin',
      body: JSON.stringify({ portal }),
    }).catch(() => undefined);
    setStaff(null);
    showToast(`Signed out of ${portalCfg.title}`);
    router.replace(portalCfg.loginPath);
  };

  const act=(queue:string,id:string,decision:string)=>setReview({queue,id,decision});
  const confirmDecision = async (event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    if(!review || working)return;
    const {queue,id,decision}=review;
    const form=new FormData(event.currentTarget);
    setWorking(true);
    try {
      const res = await fetch('/api/v1/admin/actions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'PropertyBook',
          'X-PB-Portal': portal,
        },
        credentials: 'same-origin',
        body: JSON.stringify({ queue,id,decision,revision_id:queue==='listings'?queues.listings.find(r=>r.id===id)?.revision_id:undefined,reason:form.get('reason'),external_method:form.get('method'),checked:form.has('checked') }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.message || data.error || 'Action denied');
        return;
      }
      setReview(null);
      showToast(`Updated: ${data.status}`);
      void loadQueues();
      void loadAudit();
    } catch {
      showToast('Network error');
    } finally {setWorking(false)}
  };

  const mutateTeam = async (payload: Record<string, unknown>, successMsg: string) => {
    setTeamBusy(true);
    setTeamError(null);
    try {
      const res = await fetch('/api/v1/admin/team', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'PropertyBook',
          'X-PB-Portal': portal,
        },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.message || data.error || 'Action denied';
        setTeamError(msg);
        showToast(msg);
        return false;
      }
      showToast(successMsg);
      void loadTeam();
      void loadAudit();
      return true;
    } catch {
      showToast('Network error');
      return false;
    } finally {
      setTeamBusy(false);
    }
  };

  const submitCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await mutateTeam(
      {
        action: 'create_staff',
        full_name: newName.trim(),
        email: newEmail.trim(),
        phone: newPhone.trim(),
        password: newPassword,
        staff_role: newRole,
        districts: newDistricts,
        permissions: newPermissions,
      },
      `Created ${ROLE_LABELS[newRole]} account`
    );
    if (ok) {
      setCreateOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      setNewRole('area_admin');
      setNewDistricts(['kandy']);
    }
  };

  const submitResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    if (resetPasswordVal.length < 8) {
      setResetError('Password must be at least 8 characters.');
      return;
    }
    const ok = await mutateTeam(
      { action: 'reset_password', staff_id: resetTarget.id, new_password: resetPasswordVal },
      `Password reset for ${resetTarget.display_name}`
    );
    if (ok) {
      setResetTarget(null);
      setResetPasswordVal('');
    }
  };

  const applyDefaultPermissionsForRole = (role: StaffRole) => {
    if (role === 'central_admin' || role === 'area_admin') {
      setNewPermissions([
        'listings.review',
        'verification.user',
        'verification.property',
        'business.review',
        'reports.manage',
      ]);
    } else if (role === 'support') {
      setNewPermissions(['reports.manage']);
    } else {
      setNewPermissions([]);
    }
  };

  if (authLoading) {
    return (
      <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
        <header className="topbar pb-staff-header">
          <span className="logo">Property Book</span>
          <span className="tag tag-promoted">{portalCfg.title}</span>
        </header>
        <main className="pb-narrow page-pad">
          <div className="card pad sm muted">Verifying staff credentials...</div>
        </main>
      </div>
    );
  }

  if (!staff || !staff.staff_role || !roleMatchesPortal) {
    const correctHome = staff?.staff_role ? PORTAL_CONFIG[staff.staff_role].homePath : null;
    return (
      <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
        <header className="topbar pb-staff-header">
          <span className="logo">Property Book</span>
          <span className="tag tag-promoted">{portalCfg.title}</span>
        </header>
        <main className="pb-narrow page-pad col gap-4" style={{ paddingTop: 40 }}>
          <div className="card pad col gap-3">
            <h1 className="md bold"><LocalLabel text={staff ? 'Wrong staff portal' : 'Staff sign-in required'}/></h1>
            <p className="sm muted">
              {staff
                ? `You are currently signed in as ${ROLE_LABELS[staff.staff_role!]} (${staff.email || staff.display_name}). This console requires a matching portal role.`
                : `Sign in through the dedicated ${portalCfg.title} login page to access this workspace.`}
            </p>
            {correctHome ? (
              <Link href={correctHome} className="btn btn-primary btn-block">
                Go to my assigned portal
              </Link>
            ) : (
              <Link href={portalCfg.loginPath} className="btn btn-primary btn-block">
                Open {portalCfg.title} login
              </Link>
            )}
            {staff && (
              <button type="button" className="btn btn-block" onClick={handleStaffLogout}>
                <LocalLabel text={"Sign out"}/>
              </button>
            )}
          </div>
        </main>
      </div>
    );
  }

  const allNavItems: Array<{ id: QueueTab; label: string; show: boolean }> = [
    { id: 'listings', label: 'Listing review queue', show: isCentralOrSuper || staff.staff_role === 'area_admin' },
    { id: 'user_verif', label: 'User verification (blue)', show: isCentralOrSuper || staff.staff_role === 'area_admin' },
    { id: 'prop_verif', label: 'Property verification (green)', show: isCentralOrSuper || staff.staff_role === 'area_admin' },
    { id: 'business', label: 'Business enrollment', show: isCentralOrSuper || staff.staff_role === 'area_admin' },
    { id: 'reports', label: 'Abuse reports', show: isCentralOrSuper || staff.staff_role === 'area_admin' || staff.staff_role === 'support' },
    {id:'tickets',label:'Support and appeals',show:isCentralOrSuper||staff.staff_role==='support'},
    { id: 'deletions', label: 'Deletion queue', show: isCentralOrSuper || staff.staff_role === 'support' },
    { id: 'team', label: 'Staff accounts & control', show: isCentralOrSuper },
    { id: 'audit', label: 'Audit log', show: true },
    { id:'customers',label:'Customers',show:isCentralOrSuper },
    { id: 'platform', label: 'Posting settings', show: isSuper },
  ];
  const permissions:Partial<Record<QueueTab,string>>={listings:'listings.review',business:'business.review',user_verif:'verification.user',prop_verif:'verification.property',reports:'reports.manage'};
  const navItems=allNavItems.filter(n=>n.show && (!permissions[n.id] || isSuper || staff.admin_permissions.includes('*') || staff.admin_permissions.includes(permissions[n.id]!)));
  const current=navItems.find(n=>n.id===tab);
  const queueSize=(key:QueueTab)=>{const rows=Reflect.get(queues,key);return Array.isArray(rows)?rows.length:null};

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar pb-staff-header">
        <span className="logo">Property Book</span>
        <span className="tag tag-promoted">{ROLE_LABELS[staff.staff_role]}</span>
        <div className="grow" />
        {isCentralOrSuper ? (
          <select
            className="field"
            style={{ width: 'auto', height: 36 }}
            aria-label="District scope"
            value={districtScope}
            onChange={(e) => setDistrictScope(e.target.value)}
          >
            <option value="all"><LocalLabel text={"All districts"}/></option>
            {availableDistricts.map((d) => (
              <option key={d.id} value={d.id}>{d.name_en}</option>
            ))}
          </select>
        ) : staff.staff_role === 'area_admin' ? (
          <span className="xs muted">
            Scope: {(staff.assigned_districts || []).join(', ') || 'none'}
          </span>
        ) : null}
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            setCurrentPw('');
            setNextPw('');
            setConfirmPw('');
            setPwError(null);
            setPwOpen(true);
          }}
        >
          <LocalLabel text={"Password"}/>
        </button>
        <button type="button" className="btn btn-sm" onClick={handleStaffLogout}>
          <LocalLabel text={"Sign out"}/>
        </button>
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
              <LocalLabel text={n.label}/>{queueSize(n.id)!==null?' ('+queueSize(n.id)+')':''}
            </button>
          ))}
        </aside>

        <main className="grow page-pad col gap-4">
          <h1 className="section-title"><LocalLabel text={current?.label||'Select an available queue'}/></h1>
          <label className="pb-admin-select">Go to
            <select className="field" value={current?.id||''} onChange={e=>setTab(e.target.value as QueueTab)}>
              {!current&&<option value="">Choose a queue</option>}
              {navItems.map(n=><option key={n.id} value={n.id}><LocalLabel text={n.label}/></option>)}
            </select>
          </label>
          {review&&<dialog className="pb-review card pad" ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>setReview(null)}>
            <form className="col gap-3" onSubmit={confirmDecision}>
              <h2 className="lg bold">{review.decision.replaceAll('_',' ')} · {review.id.slice(0,8)}</h2>
              {review.queue==='tickets'&&review.decision==='resolved'&&queues.tickets?.some(t=>t.id===review.id&&t.category==='recovery')&&<label>
                <LocalLabel text="Identity check outcome"/>
                <select className="field" required name="method" defaultValue="">
                  <option value=""><LocalLabel text="Choose method"/></option>
                  <option value="unconfirmed"><LocalLabel text="Identity not confirmed"/></option>
                  <option value="in_person"><LocalLabel text="In person"/></option>
                  <option value="external_video"><LocalLabel text="External video"/></option>
                </select>
                <LocalLabel text="Closing clears callback details. It does not change the login number."/>
              </label>}
              {review.queue==='user_verif'&&review.decision==='verify'&&<label>External verification method<select className="field" required name="method" defaultValue="">
                <option value="">Choose method</option><option value="phone_call">Phone call</option><option value="whatsapp_call">WhatsApp call</option><option value="external_video">External video</option><option value="in_person">In person</option>
              </select></label>}
              <label><LocalLabel text={"Reason for decision"}/><textarea className="field" name="reason" required maxLength={500} placeholder="Describe the decision without personal details"/></label>
              <label><input required name="checked" type="checkbox"/> I checked the evidence and district.</label>
              <button className="btn btn-primary" disabled={working}><LocalLabel text={"Confirm decision"}/></button>
              <button type="button" className="btn" disabled={working} onClick={()=>setReview(null)}><LocalLabel text={"Cancel"}/></button>
            </form>
          </dialog>}
          <div className="chip-scroll pb-mobile-flex">
            {navItems.map((n) => (
              <button key={n.id} type="button" className={`chip ${tab === n.id ? 'on' : ''}`} onClick={() => setTab(n.id)}>
                <LocalLabel text={n.label}/>{queueSize(n.id)!==null?' ('+queueSize(n.id)+')':''}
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

          {(tab==='customers'||tab==='platform')&&isCentralOrSuper&&<StaffControls key={tab} portal={portal} customers={tab==='customers'} onChange={()=>{void loadAudit();void loadQueues()}}/>}
          {tab === 'team' && isCentralOrSuper && (
            <div className="col gap-4">
              <div className="card pad row between wrap gap-3">
                <div className="col">
                  <h1 className="md bold"><LocalLabel text="Staff accounts &amp; control"/></h1>
                  <span className="xs muted">
                    {isSuper
                      ? 'Super Admin can create and control Central Admins, Area Admins, Support, and Finance accounts.'
                      : 'Central Admin can create and control Area Admins, Support, and Finance accounts. Super Admin and Central Admin accounts are protected.'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setTeamError(null);
                    setNewRole(manageableRoles[0] === 'central_admin' ? 'area_admin' : (manageableRoles[0] || 'area_admin'));
                    applyDefaultPermissionsForRole('area_admin');
                    setCreateOpen(true);
                  }}
                >
                  + Create staff account
                </button>
              </div>

              {teamError && (
                <div className="notice notice-danger" role="alert">
                  {teamError}
                </div>
              )}

              <div className="card tbl-wrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Staff Member</th>
                      <th>Role &amp; Status</th>
                      <th>Districts</th>
                      <th>Permissions</th>
                      <th>Controls</th>
                    </tr>
                  </thead>
                  <tbody>
                    {team.length === 0 && (
                      <tr><td colSpan={5} className="muted">No staff accounts found.</td></tr>
                    )}
                    {team.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <div className="bold">
                            {m.display_name} {m.is_self && <span className="xs muted">(you)</span>}
                          </div>
                          <div className="xs muted">{m.email || '—'}</div>
                          {m.auth_email && m.auth_email.toLowerCase() !== (m.email || '').toLowerCase() && (
                            <div className="xs" style={{ color: 'var(--c-danger)' }}>Login email: {m.auth_email}</div>
                          )}
                          {m.phone_e164 && <div className="xs muted">{m.phone_e164}</div>}
                        </td>
                        <td>
                          <div className="col gap-1">
                            {m.can_manage ? (
                              <select
                                className="field"
                                style={{ height: 32, width: 'auto' }}
                                aria-label={`Role for ${m.display_name}`}
                                disabled={teamBusy}
                                value={m.staff_role}
                                onChange={(e) =>
                                  mutateTeam(
                                    { action: 'update_role', staff_id: m.id, staff_role: e.target.value },
                                    `Updated role for ${m.display_name}`
                                  )
                                }
                              >
                                {manageableRoles.map((r) => (
                                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                                ))}
                              </select>
                            ) : (
                              <span className="tag tag-promoted" style={{ alignSelf: 'flex-start' }}>
                                {ROLE_LABELS[m.staff_role] || m.staff_role}
                              </span>
                            )}
                            <span className={`tag ${m.active ? 'tag-active' : 'tag-rejected'}`} style={{ alignSelf: 'flex-start' }}>
                              {m.active ? 'Active' : 'Suspended'}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="row gap-1 wrap">
                            {availableDistricts.map((d) => {
                              const has = m.districts.includes(d.id);
                              if (!m.can_manage) {
                                return has ? <span key={d.id} className="tag tag-promoted">{d.name_en}</span> : null;
                              }
                              return (
                                <button
                                  key={d.id}
                                  type="button"
                                  disabled={teamBusy}
                                  className={`chip ${has ? 'on' : ''}`}
                                  style={{ height: 28, fontSize: 12 }}
                                  onClick={() =>
                                    mutateTeam(
                                      { action: has ? 'remove_district' : 'assign_district', staff_id: m.id, district_id: d.id },
                                      `${has ? 'Removed' : 'Assigned'} ${d.name_en}`
                                    )
                                  }
                                >
                                  {d.name_en}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td>
                          {m.staff_role === 'super_admin' ? (
                            <span className="xs muted">All (*)</span>
                          ) : m.can_manage && availablePermissions.length > 0 ? (
                            <div className="row gap-1 wrap">
                              {availablePermissions.map((p) => {
                                const has = m.permissions.includes(p.id);
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    disabled={teamBusy}
                                    className={`chip ${has ? 'on' : ''}`}
                                    style={{ height: 26, fontSize: 11, padding: '0 8px' }}
                                    onClick={() =>
                                      mutateTeam(
                                        { action: has ? 'revoke_permission' : 'grant_permission', staff_id: m.id, permission: p.id },
                                        `${has ? 'Revoked' : 'Granted'} ${p.id}`
                                      )
                                    }
                                  >
                                    {p.id}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="xs muted">{m.permissions.join(', ') || 'none'}</span>
                          )}
                        </td>
                        <td>
                          {m.can_manage ? (
                            <div className="row gap-1 wrap">
                              <button
                                type="button"
                                className="btn btn-sm"
                                disabled={teamBusy}
                                onClick={() => {
                                  setResetTarget(m);
                                  setResetPasswordVal('');
                                  setResetError(null);
                                }}
                              >
                                Reset PW
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                disabled={teamBusy}
                                onClick={() =>
                                  mutateTeam(
                                    { action: 'revoke_sessions', staff_id: m.id },
                                    `Signed out ${m.display_name}`
                                  )
                                }
                              >
                                Force logout
                              </button>
                              {m.active ? (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-danger"
                                  disabled={teamBusy}
                                  onClick={() =>
                                    mutateTeam(
                                      { action: 'suspend_staff', staff_id: m.id },
                                      `Suspended ${m.display_name}`
                                    )
                                  }
                                >
                                  <LocalLabel text={"Suspend"}/>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-primary"
                                  disabled={teamBusy}
                                  onClick={() =>
                                    mutateTeam(
                                      { action: 'reactivate_staff', staff_id: m.id },
                                      `Reactivated ${m.display_name}`
                                    )
                                  }
                                >
                                  <LocalLabel text={"Reactivate"}/>
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="xs muted">Protected</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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

          {tab !== 'platform' && tab !== 'customers' && tab !== 'team' && tab !== 'audit' && (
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

                  {!loading && queueSize(tab)===0 && (
                    <tr><td colSpan={4} className="muted">No records in this queue for the selected scope.</td></tr>
                  )}
                  {!loading && tab === 'listings' && queues.listings.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.public_code}</td>
                      <td><strong>{r.title}</strong><div>{r.category_id} · LKR {(r.price_minor/100).toLocaleString()}</div><div>{r.public_location_label}</div><details><summary><LocalLabel text={"Review details"}/></summary>{r.previous&&<><strong><LocalLabel text={"Live version"}/></strong><p>{r.previous.title} · LKR {(r.previous.price_minor/100).toLocaleString()} · {r.previous.public_location_label}, {r.previous.district_id}</p><p>{r.previous.description}</p><Summary data={r.previous.attributes?.summary}/><strong><LocalLabel text={"Proposed changes"}/></strong>{r.photo_position!==undefined&&<figure><figcaption>Replacement for photo {r.photo_position+1}</figcaption><img className="pb-detail-image" alt="Proposed replacement" src={'/api/v1/media/photos/'+r.id+'/'+r.photo_position+'?portal='+portal+'&revision='+r.revision_id}/></figure>}</>}{Array.from({length:r.photo_count||0},(_,i)=><img key={i} className="pb-detail-image" alt={"Photo "+(i+1)} src={"/api/v1/media/photos/"+r.id+"/"+i+"?portal="+portal}/>)}<p>{r.description}</p><Summary data={Reflect.get(r,'attributes')?.summary}/><p>Submitted {new Date(r.created_at).toLocaleString()}</p></details></td>
                      <td className="muted">{r.district_id}</td>
                      <td>
                        <div className="row gap-2 wrap">
                          <span className="tag tag-pending">{r.status}</span>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => act('listings', r.id, 'approve')}><LocalLabel text={"Approve"}/></button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => act('listings', r.id, 'request_changes')}><LocalLabel text={"Request changes"}/></button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => act('listings', r.id, 'reject')}><LocalLabel text={"Reject"}/></button>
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
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => act('user_verif', r.id, 'verify')}><LocalLabel text={"Verify"}/></button>
                          <button type="button" className="btn btn-sm" onClick={() => act('user_verif', r.id, 'info_required')}><LocalLabel text="Info"/></button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => act('user_verif', r.id, 'reject')}><LocalLabel text={"Reject"}/></button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {!loading && tab === 'prop_verif' && queues.prop_verif.map((r) => (
                    <tr key={r.id}>
                      <td className="bold">{r.id.slice(0, 8)}</td>
                      <td>{r.listings?<a target="_blank" rel="noreferrer" href={'/listings/'+r.listings.slug}>{r.listings.title}</a>:r.listing_id.slice(0,8)}<p>{r.minimal_note}</p></td>
                      <td className="muted">{r.district_id} · {(r.evidence_types || []).join(', ')}</td>
                      <td>
                        <div className="row gap-2 wrap">
                          <span className="tag tag-pending">{r.status}</span>
                          {r.status==='verified'?<button type="button" className="btn" onClick={()=>act('prop_verif',r.id,'revoke')}><LocalLabel text={"Revoke"}/></button>:<><button type="button" className="btn" onClick={()=>act('prop_verif',r.id,'info_required')}><LocalLabel text={"Request information"}/></button><button type="button" className="btn btn-sm btn-primary" onClick={() => act('prop_verif', r.id, 'verify')}><LocalLabel text={"Verify"}/></button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => act('prop_verif', r.id, 'reject')}><LocalLabel text={"Reject"}/></button></>}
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
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => act('business', r.id, 'approve')}><LocalLabel text={"Approve"}/></button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => act('business', r.id, 'info_required')}><LocalLabel text={"Request information"}/></button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => act('business', r.id, 'reject')}><LocalLabel text={"Reject"}/></button>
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
                              <button type="button" className="btn btn-sm" onClick={() => act('reports', r.id, 'dismiss')}><LocalLabel text="Dismiss"/></button>
                              <button type="button" className="btn btn-sm btn-danger" onClick={() => act('reports', r.id, 'uphold')}><LocalLabel text="Uphold"/></button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}

                  {!loading && tab==='tickets'&&queues.tickets?.map(t=><tr key={t.id}>
                    <td>{t.category}</td><td>{t.subject}<p>{t.body}</p></td><td>{t.status}</td><td>
                    <button className="btn btn-sm" onClick={()=>act('tickets',t.id,'in_progress')}><LocalLabel text="Start review"/></button>
                    <button className="btn btn-primary btn-sm" disabled={t.category==='recovery'&&t.status!=='in_progress'} onClick={()=>act('tickets',t.id,'resolved')}><LocalLabel text="Resolve"/></button></td>
                  </tr>)}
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

      {/* Create Staff Account Modal */}
      {createOpen && (
        <div className="scrim" role="presentation" onClick={() => setCreateOpen(false)}>
          <form
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-staff-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitCreateStaff}
          >
            <div className="handle" />
            <div className="row between">
              <h2 className="section-title" id="create-staff-title"><LocalLabel text="Create staff account"/></h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setCreateOpen(false)}>
                <IconClose size={20} />
              </button>
            </div>
            <label className="col gap-1">
              <span className="field-label"><LocalLabel text={"Full name"}/></span>
              <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} required placeholder="e.g. Ruwan Silva" />
            </label>
            <label className="col gap-1">
              <span className="field-label">Staff email (portal login)</span>
              <input className="input" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required placeholder="ruwan@propertybook.lk" />
            </label>
            <label className="col gap-1">
              <span className="field-label">Mobile number (optional)</span>
              <input className="input" type="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="077 123 4567" />
            </label>
            <label className="col gap-1">
              <span className="field-label">Initial password</span>
              <input className="input" type="password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required placeholder="At least 8 characters" />
            </label>
            <label className="col gap-1">
              <span className="field-label">Staff role</span>
              <select
                className="field"
                value={newRole}
                onChange={(e) => {
                  const r = e.target.value as StaffRole;
                  setNewRole(r);
                  applyDefaultPermissionsForRole(r);
                }}
              >
                {manageableRoles.map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
            </label>
            <div className="col gap-1">
              <span className="field-label">Assigned districts</span>
              <div className="row gap-2 wrap">
                {availableDistricts.map((d) => {
                  const on = newDistricts.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      className={`chip ${on ? 'on' : ''}`}
                      onClick={() =>
                        setNewDistricts((prev) => (prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]))
                      }
                    >
                      {d.name_en}
                    </button>
                  );
                })}
              </div>
            </div>
            {availablePermissions.length > 0 && (
              <div className="col gap-1">
                <span className="field-label">Permissions</span>
                <div className="row gap-2 wrap">
                  {availablePermissions.map((p) => {
                    const on = newPermissions.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={`chip ${on ? 'on' : ''}`}
                        style={{ height: 30, fontSize: 12 }}
                        onClick={() =>
                          setNewPermissions((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]))
                        }
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {teamError && <div className="notice notice-danger" role="alert">{teamError}</div>}
            <button type="submit" disabled={teamBusy} className="btn btn-primary btn-block">
              {teamBusy ? 'Creating...' : 'Create staff account'}
            </button>
          </form>
        </div>
      )}

      {/* Reset Staff Password Modal */}
      {resetTarget && (
        <div className="scrim" role="presentation" onClick={() => setResetTarget(null)}>
          <form
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-pw-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitResetPassword}
          >
            <div className="handle" />
            <div className="row between">
              <h2 className="section-title" id="reset-pw-title">Reset password — {resetTarget.display_name}</h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setResetTarget(null)}>
                <IconClose size={20} />
              </button>
            </div>
            <p className="xs muted">This immediately sets a new password and revokes all active sessions for {resetTarget.email}.</p>
            <label className="col gap-1">
              <span className="field-label">New password</span>
              <input className="input" type="password" minLength={8} value={resetPasswordVal} onChange={(e) => setResetPasswordVal(e.target.value)} required />
            </label>
            {resetError && <div className="notice notice-danger" role="alert">{resetError}</div>}
            <button type="submit" disabled={teamBusy} className="btn btn-primary btn-block">
              {teamBusy ? 'Resetting...' : 'Reset password & force logout'}
            </button>
          </form>
        </div>
      )}

      {/* Staff Self Password Change Modal */}
      {pwOpen && (
        <div className="scrim" role="presentation" onClick={() => setPwOpen(false)}>
          <form
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-pw-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              setPwError(null);
              if (nextPw.length < 8) {
                setPwError('New password must be at least 8 characters.');
                return;
              }
              if (nextPw !== confirmPw) {
                setPwError('New passwords do not match.');
                return;
              }
              const res = await fetch('/api/v1/staff/auth/password', {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',
                  'X-Requested-With': 'PropertyBook',
                  'X-PB-Portal': portal,
                },
                credentials: 'same-origin',
                body: JSON.stringify(
                  devMode && !currentPw
                    ? { dev_set_password: true, new_password: nextPw }
                    : { current_password: currentPw, new_password: nextPw }
                ),
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) {
                setPwError(data.message || 'Could not update password.');
                return;
              }
              setPwOpen(false);
              showToast('Staff password updated');
            }}
          >
            <div className="handle" />
            <div className="row between">
              <h2 className="section-title" id="staff-pw-title"><LocalLabel text="Change staff password"/></h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setPwOpen(false)}>
                <IconClose size={20} />
              </button>
            </div>
            <label className="col gap-1">
              <span className="field-label">{devMode ? 'Current password (optional in dev mode)' : 'Current password'}</span>
              <input className="input" type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} required={!devMode} />
            </label>
            <label className="col gap-1">
              <span className="field-label">New password</span>
              <input className="input" type="password" minLength={8} value={nextPw} onChange={(e) => setNextPw(e.target.value)} required />
            </label>
            <label className="col gap-1">
              <span className="field-label">Confirm new password</span>
              <input className="input" type="password" minLength={8} value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} required />
            </label>
            {pwError && <div className="notice notice-danger" role="alert">{pwError}</div>}
            <button type="submit" className="btn btn-primary btn-block"><LocalLabel text="Update password"/></button>
          </form>
        </div>
      )}
    </div>
  );
}
