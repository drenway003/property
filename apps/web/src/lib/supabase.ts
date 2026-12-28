// Supabase client & server helpers.
// NEVER exposes SUPABASE_SECRET_KEY to the browser.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { PlatformMode } from '@property-book/contracts';

export function getPlatformMode(): PlatformMode {
  const raw = (process.env.PLATFORM_MODE || process.env.NEXT_PUBLIC_PLATFORM_MODE || 'FREE').toUpperCase();
  return raw === 'PAID' ? 'PAID' : 'FREE';
}

function cleanEnv(value: string | undefined): string | undefined {
  const trimmed = value?.trim().replace(/^['"]|['"]$/g, '').trim();
  return trimmed || undefined;
}

export function getSupabaseUrl(): string | undefined {
  const raw = cleanEnv(process.env.SUPABASE_URL) || cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  return raw ? raw.replace(/\/+$/, '') : undefined;
}

export function getSupabasePublishableKey(): string | undefined {
  return cleanEnv(process.env.SUPABASE_PUBLISHABLE_KEY) || cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

export function getSupabaseSecretKey(): string | undefined {
  return cleanEnv(process.env.SUPABASE_SECRET_KEY);
}

function isPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const lower = value.toLowerCase();
  return (
    lower.includes('your_project_ref') ||
    lower.includes('your-project-ref') ||
    lower.includes('your_supabase_') ||
    lower.includes('<project') ||
    lower === 'changeme'
  );
}

export function isSupabaseConfigured(): boolean {
  const url = getSupabaseUrl();
  const key = getSupabaseSecretKey();
  return Boolean(url && key && !isPlaceholder(url) && !isPlaceholder(key));
}

export function createPublicSupabaseClient(token?:string|null): SupabaseClient | null {
  const url = getSupabaseUrl();
  const key = getSupabasePublishableKey();
  if (!url || !key || isPlaceholder(url) || isPlaceholder(key)) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { apikey: key, ...(token?{Authorization: "Bearer "+token}:{}) },
    },
  });
}

export function createServerAdminSupabaseClient(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const key = getSupabaseSecretKey();
  if (!url || !key || isPlaceholder(url) || isPlaceholder(key)) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { apikey: key },
    },
  });
}
