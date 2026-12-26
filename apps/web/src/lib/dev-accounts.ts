// DEV / STAGING ONLY account roster and Supabase provisioner.
// Strictly disabled in production unless ALLOW_DEV_ACCOUNT_SWITCHER === 'true'.
// Uses real Supabase Auth users, public.profiles, staff_accounts, admin_districts,
// and admin_permissions with NO hardcoded passwords in source code.
import crypto from 'node:crypto';
import type { Locale } from '@property-book/contracts';
import { createServerAdminSupabaseClient } from './supabase';
import { phoneToAuthEmail, resolveAuthUserFromProfile, type AuthUser } from './auth';

export type DevAccountGroup = 'staff' | 'customer';

export interface DevAccountSpec {
  key: string;
  group: DevAccountGroup;
  label: string;
  description: string;
  fullName: string;
  phoneE164: string;
  email: string;
  language: Locale;
  redirectTo: string;
  // Fixed UUID when reusing seeded rows from db/seeds/0003_grants_and_all_demo_data.sql
  seededProfileId?: string;
  publicSlug: string;
  advertiserCategory: 'owner' | 'agent' | 'developer' | 'company';
  userVerificationStatus: 'not_requested' | 'pending' | 'info_required' | 'verified';
  businessStatus: 'none' | 'under_review' | 'approved';
  phoneVerified: boolean;
  staff?: {
    role: 'super_admin' | 'central_admin' | 'area_admin' | 'support' | 'finance';
    districts: string[];
    permissions: string[];
  };
}

export function isDevAccountsEnabled(): boolean {
  if (process.env.ALLOW_DEV_ACCOUNT_SWITCHER === 'false') return false;
  return process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEV_ACCOUNT_SWITCHER === 'true';
}

export const DEV_ACCOUNTS: DevAccountSpec[] = [
  // -------------------- STAFF & ADMIN ROLES --------------------
  {
    key: 'super-admin',
    group: 'staff',
    label: 'Super Admin',
    description: 'Full access to all queues, Team & districts management, Audit log, and FREE lock.',
    fullName: 'Property Book Admin',
    phoneE164: '+94770000001',
    email: 'admin@propertybook.lk',
    language: 'en',
    redirectTo: '/super-admin',
    publicSlug: 'super-admin-pb',
    advertiserCategory: 'company',
    userVerificationStatus: 'verified',
    businessStatus: 'none',
    phoneVerified: true,
    staff: {
      role: 'super_admin',
      districts: ['kandy', 'colombo'],
      permissions: ['*'],
    },
  },
  {
    key: 'central-admin',
    group: 'staff',
    label: 'Central Admin',
    description: 'Reviews all districts (Kandy & Colombo) across listings, verification, business & reports.',
    fullName: 'Central Admin Demo',
    phoneE164: '+94770000002',
    email: 'central@propertybook.lk',
    language: 'en',
    redirectTo: '/central-admin',
    publicSlug: 'central-admin-pb',
    advertiserCategory: 'company',
    userVerificationStatus: 'verified',
    businessStatus: 'none',
    phoneVerified: true,
    staff: {
      role: 'central_admin',
      districts: ['kandy', 'colombo'],
      permissions: [
        'listings.review',
        'verification.user',
        'verification.property',
        'business.review',
        'reports.manage',
      ],
    },
  },
  {
    key: 'area-admin-kandy',
    group: 'staff',
    label: 'Area Admin — Kandy',
    description: 'Scoped strictly to Kandy listings, verification, business & reports (cannot touch Colombo).',
    fullName: 'Kandy Area Admin Demo',
    phoneE164: '+94770000003',
    email: 'area.kandy@propertybook.lk',
    language: 'si',
    redirectTo: '/area-admin',
    publicSlug: 'area-admin-pb',
    advertiserCategory: 'owner',
    userVerificationStatus: 'verified',
    businessStatus: 'none',
    phoneVerified: true,
    staff: {
      role: 'area_admin',
      districts: ['kandy'],
      permissions: [
        'listings.review',
        'verification.user',
        'verification.property',
        'business.review',
        'reports.manage',
      ],
    },
  },
  {
    key: 'support-staff',
    group: 'staff',
    label: 'Support Agent',
    description: 'Handles Abuse reports and Deletion queue only (no verification or team access).',
    fullName: 'Support Agent Demo',
    phoneE164: '+94770000004',
    email: 'support@propertybook.lk',
    language: 'en',
    redirectTo: '/support',
    publicSlug: 'support-pb',
    advertiserCategory: 'owner',
    userVerificationStatus: 'verified',
    businessStatus: 'none',
    phoneVerified: true,
    staff: {
      role: 'support',
      districts: ['kandy', 'colombo'],
      permissions: ['reports.manage'],
    },
  },
  {
    key: 'finance-staff',
    group: 'staff',
    label: 'Finance Officer',
    description: 'Read-only access to Audit log and FREE mode lock status.',
    fullName: 'Finance Officer Demo',
    phoneE164: '+94770000005',
    email: 'finance@propertybook.lk',
    language: 'en',
    redirectTo: '/finance',
    publicSlug: 'finance-pb',
    advertiserCategory: 'owner',
    userVerificationStatus: 'verified',
    businessStatus: 'none',
    phoneVerified: true,
    staff: {
      role: 'finance',
      districts: [],
      permissions: [],
    },
  },
  {
    key: 'area-admin-colombo',
    group: 'staff',
    label: 'Area Admin — Colombo',
    description: 'Scoped strictly to Colombo listings, verification, business & reports (cannot touch Kandy).',
    fullName: 'Dev Colombo Area Admin',
    phoneE164: '+94770000007',
    email: 'colombo-admin-dev@propertybook.lk',
    language: 'ta',
    redirectTo: '/area-admin',
    publicSlug: 'dev-colombo-admin',
    advertiserCategory: 'owner',
    userVerificationStatus: 'verified',
    businessStatus: 'none',
    phoneVerified: true,
    staff: {
      role: 'area_admin',
      districts: ['colombo'],
      permissions: [
        'listings.review',
        'verification.user',
        'verification.property',
        'business.review',
        'reports.manage',
      ],
    },
  },

  // -------------------- CUSTOMER & ADVERTISER ACCOUNTS --------------------
  {
    key: 'owner-verified',
    group: 'customer',
    label: 'Verified Owner (Kasun Perera)',
    description: 'Blue verified owner with live active listings in Peradeniya, Kandy.',
    fullName: 'Kasun Perera',
    phoneE164: '+94770000101',
    email: 'kasun.demo@example.invalid',
    language: 'en',
    redirectTo: '/profile',
    seededProfileId: '11111111-1111-4111-8111-111111111101',
    publicSlug: 'kasun-perera-demo',
    advertiserCategory: 'owner',
    userVerificationStatus: 'verified',
    businessStatus: 'none',
    phoneVerified: true,
  },
  {
    key: 'owner-sharing',
    group: 'customer',
    label: 'Room Sharing Owner (Nadeesha Silva)',
    description: 'Sinhala-preferred verified owner with active shared room listing in Kandy.',
    fullName: 'Nadeesha Silva',
    phoneE164: '+94770000102',
    email: phoneToAuthEmail('+94770000102'),
    language: 'si',
    redirectTo: '/profile',
    seededProfileId: '11111111-1111-4111-8111-111111111102',
    publicSlug: 'nadeesha-silva-demo',
    advertiserCategory: 'owner',
    userVerificationStatus: 'verified',
    businessStatus: 'none',
    phoneVerified: true,
  },
  {
    key: 'business-agent',
    group: 'customer',
    label: 'Business Agent (Nimali Fernando)',
    description: 'Verified identity + approved Business profile with 3 active Colombo listings.',
    fullName: 'Nimali Fernando',
    phoneE164: '+94770000103',
    email: 'nimali.demo@example.invalid',
    language: 'en',
    redirectTo: '/profile',
    seededProfileId: '11111111-1111-4111-8111-111111111103',
    publicSlug: 'nimali-fernando-demo',
    advertiserCategory: 'agent',
    userVerificationStatus: 'verified',
    businessStatus: 'approved',
    phoneVerified: true,
  },
  {
    key: 'owner-pending',
    group: 'customer',
    label: 'Pending Owner (Sample Owner A)',
    description: 'Identity verification pending with a pending listing in Kandy review queue.',
    fullName: 'Sample Owner A',
    phoneE164: '+94770000104',
    email: phoneToAuthEmail('+94770000104'),
    language: 'en',
    redirectTo: '/post',
    seededProfileId: '11111111-1111-4111-8111-111111111104',
    publicSlug: 'sample-owner-a',
    advertiserCategory: 'owner',
    userVerificationStatus: 'pending',
    businessStatus: 'none',
    phoneVerified: true,
  },
  {
    key: 'agent-under-review',
    group: 'customer',
    label: 'Agent Under Review (Sample Agent B)',
    description: 'Identity info_required + business profile under_review with pending Colombo listing.',
    fullName: 'Sample Agent B',
    phoneE164: '+94770000105',
    email: phoneToAuthEmail('+94770000105'),
    language: 'en',
    redirectTo: '/profile',
    seededProfileId: '11111111-1111-4111-8111-111111111105',
    publicSlug: 'sample-agent-b',
    advertiserCategory: 'agent',
    userVerificationStatus: 'info_required',
    businessStatus: 'under_review',
    phoneVerified: true,
  },
  {
    key: 'basic-customer',
    group: 'customer',
    label: 'New Basic Customer (Amal Perera)',
    description: 'Unverified buyer/tenant account (OTP pending, no listings, cannot access /admin).',
    fullName: 'Amal Perera',
    phoneE164: '+94770000106',
    email: phoneToAuthEmail('+94770000106'),
    language: 'en',
    redirectTo: '/',
    publicSlug: 'amal-perera-dev',
    advertiserCategory: 'owner',
    userVerificationStatus: 'not_requested',
    businessStatus: 'none',
    phoneVerified: false,
  },
];

export function findDevAccount(key: string): DevAccountSpec | undefined {
  return DEV_ACCOUNTS.find((a) => a.key === key);
}

// Lookup auth user ID by email using Supabase Admin API (handles pagination).
async function findAuthUserIdByEmail(
  sb: NonNullable<ReturnType<typeof createServerAdminSupabaseClient>>,
  email: string
): Promise<string | null> {
  const target = email.toLowerCase();
  for (let page = 1; page <= 5; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data?.users?.length) break;
    const hit = data.users.find((u) => (u.email || '').toLowerCase() === target);
    if (hit?.id) return hit.id;
    if (data.users.length < 200) break;
  }
  return null;
}

export async function ensureDevAccountInSupabase(
  spec: DevAccountSpec
): Promise<{ authUserId: string; profileId: string; email: string }> {
  const sb = createServerAdminSupabaseClient();
  if (!sb) throw new Error('SUPABASE_NOT_CONFIGURED');

  // Use staff email for staff accounts, synthetic phone email for customer accounts
  const authEmail = spec.staff ? spec.email.toLowerCase() : phoneToAuthEmail(spec.phoneE164);

  // 1. Find existing profile (by seeded ID, phone, or slug)
  let profileRow: { id: string; auth_user_id: string | null } | null = null;
  if (spec.seededProfileId) {
    const { data } = await sb.from('profiles').select('id, auth_user_id').eq('id', spec.seededProfileId).maybeSingle();
    if (data) profileRow = data;
  }
  if (!profileRow) {
    const { data } = await sb.from('profiles').select('id, auth_user_id').eq('phone_e164', spec.phoneE164).maybeSingle();
    if (data) profileRow = data;
  }
  if (!profileRow) {
    const { data } = await sb.from('profiles').select('id, auth_user_id').eq('public_slug', spec.publicSlug).maybeSingle();
    if (data) profileRow = data;
  }

  // 2. Ensure Auth user exists (random per-account password unless caller explicitly supplies DEV_TEST_PASSWORD)
  let authUserId: string | null = profileRow?.auth_user_id || (await findAuthUserIdByEmail(sb, authEmail));
  if (!authUserId) {
    const initialPassword =
      process.env.DEV_TEST_PASSWORD?.trim() || `Dev-${crypto.randomBytes(12).toString('base64url')}!`;
    const { data: created, error: createErr } = await sb.auth.admin.createUser({
      email: authEmail,
      password: initialPassword,
      email_confirm: true,
      user_metadata: {
        full_name: spec.fullName,
        phone_e164: spec.phoneE164,
        dev_account_key: spec.key,
      },
    });
    if (createErr || !created?.user?.id) {
      throw new Error(createErr?.message || `Failed to create auth user for ${spec.key}`);
    }
    authUserId = created.user.id;
  }

  // 3. Create or link profile row
  let profileId = profileRow?.id || '';
  if (!profileId) {
    const { data: inserted, error: insErr } = await sb
      .from('profiles')
      .insert({
        ...(spec.seededProfileId ? { id: spec.seededProfileId } : {}),
        public_slug: spec.publicSlug,
        auth_user_id: authUserId,
        full_name: spec.fullName,
        display_name: spec.fullName,
        phone_e164: spec.phoneE164,
        phone_verified_at: spec.phoneVerified ? new Date().toISOString() : null,
        email: spec.email.endsWith('@auth.propertybook.lk') ? null : spec.email,
        preferred_language: spec.language,
        advertiser_category: spec.advertiserCategory,
        account_state: 'active',
        user_verification_status: spec.userVerificationStatus,
        user_verified_until:
          spec.userVerificationStatus === 'verified'
            ? new Date(Date.now() + 365 * 86400_000).toISOString()
            : null,
        business_status: spec.businessStatus,
      })
      .select('id')
      .single();
    if (insErr || !inserted?.id) {
      throw new Error(insErr?.message || `Failed to create profile for ${spec.key}`);
    }
    profileId = inserted.id;
  } else if (profileRow?.auth_user_id !== authUserId) {
    const { error: updErr } = await sb
      .from('profiles')
      .update({ auth_user_id: authUserId, account_state: 'active', updated_at: new Date().toISOString() })
      .eq('id', profileId);
    if (updErr) throw new Error(updErr.message);
  }

  // 3b. Resolve actual Auth email so generateLink() always targets the linked user
  let resolvedEmail = authEmail;
  const { data: userLookup } = await sb.auth.admin.getUserById(authUserId);
  if (userLookup?.user?.email) {
    resolvedEmail = userLookup.user.email;
  }

  // 4. Sync staff role, district scope & granular permissions
  if (spec.staff) {
    const { data: existingStaff } = await sb
      .from('staff_accounts')
      .select('id')
      .eq('profile_id', profileId)
      .maybeSingle();

    let staffId = existingStaff?.id || '';
    if (!staffId) {
      const { data: newStaff, error: staffErr } = await sb
        .from('staff_accounts')
        .insert({
          profile_id: profileId,
          staff_role: spec.staff.role,
          mfa_enabled: false,
          active: true,
        })
        .select('id')
        .single();
      if (staffErr || !newStaff?.id) {
        throw new Error(staffErr?.message || `Failed to create staff record for ${spec.key}`);
      }
      staffId = newStaff.id;
    } else {
      await sb
        .from('staff_accounts')
        .update({ staff_role: spec.staff.role, active: true, revoked_at: null })
        .eq('id', staffId);
    }

    // Sync assigned districts idempotently
    await sb.from('admin_districts').delete().eq('staff_id', staffId);
    if (spec.staff.districts.length > 0) {
      await sb.from('admin_districts').insert(
        spec.staff.districts.map((district_id) => ({
          staff_id: staffId,
          district_id,
          assigned_by: staffId,
        }))
      );
    }

    // Sync granular permissions idempotently
    await sb.from('admin_permissions').delete().eq('staff_id', staffId);
    if (spec.staff.permissions.length > 0) {
      await sb.from('admin_permissions').insert(
        spec.staff.permissions.map((permission) => ({
          staff_id: staffId,
          permission,
          granted_by: staffId,
        }))
      );
    }
  }

  return { authUserId, profileId, email: resolvedEmail };
}

// Create a genuine Supabase Auth session for a dev account via admin magiclink + verifyOtp
// (requires zero hardcoded passwords and works even if publishable key is pending update).
export async function issueDevSessionForAccount(spec: DevAccountSpec): Promise<{
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}> {
  const sb = createServerAdminSupabaseClient();
  if (!sb) throw new Error('SUPABASE_NOT_CONFIGURED');

  const { authUserId, email } = await ensureDevAccountInSupabase(spec);

  let session: { access_token: string; refresh_token: string } | null = null;
  let lastErr = 'Could not verify dev sign-in token';

  for (let attempt = 1; attempt <= 2; attempt++) {
    const { data: linkData, error: linkErr } = await sb.auth.admin.generateLink({
      type: 'magiclink',
      email,
    });

    const hashedToken = linkData?.properties?.hashed_token;
    if (linkErr || !hashedToken) {
      lastErr = linkErr?.message || 'Could not generate dev sign-in token';
      continue;
    }

    const sbVerify = createServerAdminSupabaseClient();
    if (!sbVerify) throw new Error('SUPABASE_NOT_CONFIGURED');

    const { data: verifyData, error: verifyErr } = await sbVerify.auth.verifyOtp({
      type: 'magiclink',
      token_hash: hashedToken,
    });

    if (!verifyErr && verifyData?.session?.access_token && verifyData?.session?.refresh_token) {
      session = {
        access_token: verifyData.session.access_token,
        refresh_token: verifyData.session.refresh_token,
      };
      break;
    }

    lastErr = verifyErr?.message || 'Could not verify dev sign-in token';
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  if (!session) {
    throw new Error(lastErr);
  }

  const user = await resolveAuthUserFromProfile(sb, authUserId);
  if (!user) {
    throw new Error('Profile could not be loaded for dev account');
  }

  return {
    user,
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
  };
}
