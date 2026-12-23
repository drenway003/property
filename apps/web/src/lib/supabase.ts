// Supabase client & server helpers + safe dev synthetic fallback
// NEVER exposes SUPABASE_SECRET_KEY to the browser.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { PlatformMode } from '@property-book/contracts';

export function getPlatformMode(): PlatformMode {
  const raw = (process.env.PLATFORM_MODE || process.env.NEXT_PUBLIC_PLATFORM_MODE || 'FREE').toUpperCase();
  return raw === 'PAID' ? 'PAID' : 'FREE';
}

export function isDevFallbackAllowed(): boolean {
  return process.env.ALLOW_DEV_SEED_FALLBACK === 'true' && process.env.NODE_ENV !== 'production';
}

export function getSupabaseUrl(): string | undefined {
  return process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
}

export function getSupabasePublishableKey(): string | undefined {
  return process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
}

export function getSupabaseSecretKey(): string | undefined {
  return process.env.SUPABASE_SECRET_KEY;
}

export function createPublicSupabaseClient(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const key = getSupabasePublishableKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createServerAdminSupabaseClient(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const key = getSupabaseSecretKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { apikey: key },
    },
  });
}
