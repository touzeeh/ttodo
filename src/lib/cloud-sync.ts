import { migratePersistedData } from './schema'
import { supabase } from './supabase'
import { SCHEMA_VERSION, type PersistedData } from '../types/tracker'
import { readDailyGoal, writeDailyGoal } from './study-stats'
import { isSoundMuted, setSoundMuted } from './sound'

export interface RemoteTrackerRow {
  user_id: string
  schema_version: number
  data: PersistedData
  daily_goal: number
  sound_muted: boolean
  updated_at: string
}

export type CloudSyncResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string }

/**
 * Loads the authenticated user's persisted tracker state from Supabase Postgres.
 * Returns null if the user has never synced before (first login).
 */
export async function fetchRemoteTrackerState(
  userId: string,
): Promise<CloudSyncResult<RemoteTrackerRow | null>> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' }
  const { data, error } = await supabase
    .from('user_tracker_state')
    .select('user_id, schema_version, data, daily_goal, sound_muted, updated_at')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) {
    return { ok: false, error: error.message }
  }
  if (!data) return { ok: true, value: null }

  const migrated = migratePersistedData(
    data.data,
    typeof data.schema_version === 'number' ? data.schema_version : SCHEMA_VERSION,
  )
  if (!migrated.ok) {
    return { ok: false, error: `Cloud data validation failed: ${migrated.error}` }
  }

  return {
    ok: true,
    value: {
      user_id: data.user_id,
      schema_version: SCHEMA_VERSION,
      data: migrated.value,
      daily_goal:
        typeof data.daily_goal === 'number' ? data.daily_goal : readDailyGoal(),
      sound_muted:
        typeof data.sound_muted === 'boolean' ? data.sound_muted : isSoundMuted(),
      updated_at: data.updated_at,
    },
  }
}

/**
 * Upserts the user's full tracker snapshot & preferences into Supabase Postgres.
 */
export async function pushRemoteTrackerState(
  userId: string,
  persisted: PersistedData,
  prefs?: { dailyGoal?: number; soundMuted?: boolean },
): Promise<CloudSyncResult<string>> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' }

  const nowIso = new Date().toISOString()
  const { data, error } = await supabase
    .from('user_tracker_state')
    .upsert(
      {
        user_id: userId,
        schema_version: SCHEMA_VERSION,
        data: persisted,
        daily_goal: prefs?.dailyGoal ?? readDailyGoal(),
        sound_muted: prefs?.soundMuted ?? isSoundMuted(),
        updated_at: nowIso,
      },
      { onConflict: 'user_id' },
    )
    .select('updated_at')
    .single()

  if (error) {
    return { ok: false, error: error.message }
  }
  return { ok: true, value: data?.updated_at ?? nowIso }
}

/**
 * Applies downloaded remote preferences cleanly to localStorage.
 */
export function applyRemotePrefsLocally(
  dailyGoal: number,
  soundMuted: boolean,
): void {
  writeDailyGoal(dailyGoal)
  setSoundMuted(soundMuted)
}
