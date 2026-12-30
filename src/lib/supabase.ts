import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Public client-side Supabase URL and publishable key (safe to ship in browser
// bundles; all table access is strictly enforced by Row-Level Security policies).
// Environment variables override these defaults when set.
const DEFAULT_SUPABASE_URL = 'https://adhkwitrarzwbiftkvif.supabase.co'
const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_-MqzxAKSed52Ktn4qg_3EQ_ZvkrqOQg'

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL
const supabasePublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured =
  supabaseUrl.length > 0 && supabasePublishableKey.length > 0

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
