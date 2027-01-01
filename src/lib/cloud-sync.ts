import { migratePersistedData } from './schema'
import { supabase } from './supabase'
import {
  SCHEMA_VERSION,
  TICK_COLUMNS,
  type PersistedData,
} from '../types/tracker'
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

export interface CloudSnapshotMeta {
  id: string
  label: string
  schema_version: number
  total_ticks: number
  studied_units: number
  created_at: string
}

export interface StudySessionRow {
  id: string
  subject_id: string
  unit_id: string | null
  mode: 'focus-25' | 'focus-50' | 'break-5'
  duration_seconds: number
  completed_at: string
}

export type CloudSyncResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string }

function summarizePersisted(data: PersistedData): {
  totalTicks: number
  studiedUnits: number
} {
  let totalTicks = 0
  let studiedUnits = 0
  for (const s of data.subjects) {
    for (const u of s.units) {
      if (u.studied) studiedUnits += 1
      for (const col of TICK_COLUMNS) {
        if (u[col]) totalTicks += 1
      }
    }
  }
  return { totalTicks, studiedUnits }
}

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

/** Saves a named/auto recovery snapshot in Supabase `public.cloud_snapshots`. */
export async function createCloudSnapshot(
  userId: string,
  persisted: PersistedData,
  label = 'Manual snapshot',
): Promise<CloudSyncResult<CloudSnapshotMeta>> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' }
  const { totalTicks, studiedUnits } = summarizePersisted(persisted)
  const cleanLabel = label.trim().slice(0, 80) || 'Manual snapshot'
  const { data, error } = await supabase
    .from('cloud_snapshots')
    .insert({
      user_id: userId,
      label: cleanLabel,
      schema_version: SCHEMA_VERSION,
      total_ticks: totalTicks,
      studied_units: studiedUnits,
      data: persisted,
    })
    .select('id, label, schema_version, total_ticks, studied_units, created_at')
    .single()

  if (error) return { ok: false, error: error.message }
  return { ok: true, value: data as CloudSnapshotMeta }
}

export async function listCloudSnapshots(
  userId: string,
  limit = 8,
): Promise<CloudSyncResult<CloudSnapshotMeta[]>> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' }
  const { data, error } = await supabase
    .from('cloud_snapshots')
    .select('id, label, schema_version, total_ticks, studied_units, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) return { ok: false, error: error.message }
  return { ok: true, value: (data ?? []) as CloudSnapshotMeta[] }
}

export async function fetchCloudSnapshotData(
  userId: string,
  snapshotId: string,
): Promise<CloudSyncResult<PersistedData>> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' }
  const { data, error } = await supabase
    .from('cloud_snapshots')
    .select('data, schema_version')
    .eq('user_id', userId)
    .eq('id', snapshotId)
    .single()

  if (error) return { ok: false, error: error.message }
  const migrated = migratePersistedData(
    data.data,
    typeof data.schema_version === 'number' ? data.schema_version : SCHEMA_VERSION,
  )
  if (!migrated.ok) {
    return { ok: false, error: `Snapshot validation failed: ${migrated.error}` }
  }
  return { ok: true, value: migrated.value }
}

export async function deleteCloudSnapshot(
  userId: string,
  snapshotId: string,
): Promise<CloudSyncResult<void>> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' }
  const { error } = await supabase
    .from('cloud_snapshots')
    .delete()
    .eq('user_id', userId)
    .eq('id', snapshotId)
  if (error) return { ok: false, error: error.message }
  return { ok: true, value: undefined }
}

/** Persists a completed Focus Timer session in Supabase `public.study_sessions`. */
export async function logStudySession(
  userId: string,
  session: {
    subjectId: string
    unitId?: string | null
    mode: 'focus-25' | 'focus-50' | 'break-5'
    durationSeconds: number
  },
): Promise<CloudSyncResult<StudySessionRow>> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' }
  const clamped = Math.max(1, Math.min(14400, Math.round(session.durationSeconds)))
  const { data, error } = await supabase
    .from('study_sessions')
    .insert({
      user_id: userId,
      subject_id: session.subjectId.slice(0, 80),
      unit_id: session.unitId ? session.unitId.slice(0, 80) : null,
      mode: session.mode,
      duration_seconds: clamped,
    })
    .select('id, subject_id, unit_id, mode, duration_seconds, completed_at')
    .single()

  if (error) return { ok: false, error: error.message }
  return { ok: true, value: data as StudySessionRow }
}

export async function listStudySessions(
  userId: string,
  limit = 15,
): Promise<CloudSyncResult<StudySessionRow[]>> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' }
  const { data, error } = await supabase
    .from('study_sessions')
    .select('id, subject_id, unit_id, mode, duration_seconds, completed_at')
    .eq('user_id', userId)
    .order('completed_at', { ascending: false })
    .limit(limit)

  if (error) return { ok: false, error: error.message }
  return { ok: true, value: (data ?? []) as StudySessionRow[] }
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
