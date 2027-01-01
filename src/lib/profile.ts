import { supabase } from './supabase'

export const LOCAL_PROFILE_KEY = 't-todo-profile'
export const PROFILE_UPDATED_EVENT = 't-todo-profile-updated'

export const AVATAR_ACCENTS = [
  '#3dfc8a',
  '#fd9432',
  '#65B8E8',
  '#B59AE9',
  '#6BD0AF',
  '#F08098',
  '#96A9F2',
] as const

export interface UserProfile {
  displayName: string
  college: string
  branch: string
  semesterLabel: string
  targetGoal: string
  avatarAccent: string
  updatedAt: string | null
}

export const DEFAULT_PROFILE: UserProfile = {
  displayName: '',
  college: '',
  branch: 'B.Tech CSE',
  semesterLabel: 'Sem 3 · End-Sem',
  targetGoal: '',
  avatarAccent: '#3dfc8a',
  updatedAt: null,
}

function sanitizeProfile(raw: Partial<UserProfile>): UserProfile {
  const accent =
    typeof raw.avatarAccent === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.avatarAccent)
      ? raw.avatarAccent
      : DEFAULT_PROFILE.avatarAccent
  return {
    displayName: typeof raw.displayName === 'string' ? raw.displayName.slice(0, 80) : '',
    college: typeof raw.college === 'string' ? raw.college.slice(0, 120) : '',
    branch: typeof raw.branch === 'string' ? raw.branch.slice(0, 80) : DEFAULT_PROFILE.branch,
    semesterLabel:
      typeof raw.semesterLabel === 'string'
        ? raw.semesterLabel.slice(0, 60)
        : DEFAULT_PROFILE.semesterLabel,
    targetGoal: typeof raw.targetGoal === 'string' ? raw.targetGoal.slice(0, 160) : '',
    avatarAccent: accent,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  }
}

export function readLocalProfile(): UserProfile {
  if (typeof window === 'undefined') return DEFAULT_PROFILE
  try {
    const raw = window.localStorage.getItem(LOCAL_PROFILE_KEY)
    if (!raw) return DEFAULT_PROFILE
    const parsed = JSON.parse(raw) as Partial<UserProfile>
    return sanitizeProfile(parsed)
  } catch {
    return DEFAULT_PROFILE
  }
}

export function writeLocalProfile(profile: UserProfile): void {
  if (typeof window === 'undefined') return
  const clean = sanitizeProfile(profile)
  try {
    window.localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(clean))
    window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT))
  } catch {
    // ignore storage errors
  }
}

export function getProfileInitials(displayName: string, email: string | null): string {
  const source = displayName.trim() || email?.split('@')[0]?.trim() || 'T'
  const parts = source.split(/[\s._-]+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

export type ProfileResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string }

export async function fetchRemoteProfile(
  userId: string,
): Promise<ProfileResult<UserProfile | null>> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' }
  const { data, error } = await supabase
    .from('user_profiles')
    .select('display_name, college, branch, semester_label, target_goal, avatar_accent, updated_at')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) return { ok: false, error: error.message }
  if (!data) return { ok: true, value: null }

  return {
    ok: true,
    value: sanitizeProfile({
      displayName: data.display_name,
      college: data.college,
      branch: data.branch,
      semesterLabel: data.semester_label,
      targetGoal: data.target_goal,
      avatarAccent: data.avatar_accent,
      updatedAt: data.updated_at,
    }),
  }
}

export async function upsertRemoteProfile(
  userId: string,
  profile: UserProfile,
): Promise<ProfileResult<UserProfile>> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' }
  const clean = sanitizeProfile(profile)
  const { data, error } = await supabase
    .from('user_profiles')
    .upsert(
      {
        user_id: userId,
        display_name: clean.displayName.trim(),
        college: clean.college.trim(),
        branch: clean.branch.trim() || DEFAULT_PROFILE.branch,
        semester_label: clean.semesterLabel.trim() || DEFAULT_PROFILE.semesterLabel,
        target_goal: clean.targetGoal.trim(),
        avatar_accent: clean.avatarAccent,
      },
      { onConflict: 'user_id' },
    )
    .select('display_name, college, branch, semester_label, target_goal, avatar_accent, updated_at')
    .single()

  if (error) return { ok: false, error: error.message }

  const saved = sanitizeProfile({
    displayName: data.display_name,
    college: data.college,
    branch: data.branch,
    semesterLabel: data.semester_label,
    targetGoal: data.target_goal,
    avatarAccent: data.avatar_accent,
    updatedAt: data.updated_at,
  })
  writeLocalProfile(saved)
  return { ok: true, value: saved }
}
