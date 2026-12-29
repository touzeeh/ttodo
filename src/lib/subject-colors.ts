import type { ThemeMode } from '../types/tracker'

export interface SubjectColorTokens {
  accent: string
  surface: string
  border: string
}

interface SubjectColorPair {
  light: string
  dark: string
}

/**
 * Each subject gets a stable identity color. The light and dark values are
 * tuned separately so the same subject remains recognizable without making
 * dark mode look fluorescent.
 */
const SUBJECT_COLORS: Record<string, SubjectColorPair> = {
  'data-structures': { light: '#176B9A', dark: '#65B8E8' },
  'discrete-maths': { light: '#6845A8', dark: '#B59AE9' },
  oopm: { light: '#167A5D', dark: '#6BD0AF' },
  'digital-system': { light: '#A84F13', dark: '#F1A168' },
  eees: { light: '#AE3652', dark: '#F08098' },
  bcem: { light: '#3D55A0', dark: '#96A9F2' },
  'maths-2': { light: '#17727C', dark: '#69C7CE' },
  'engineering-physics': { light: '#93600B', dark: '#E6B95C' },
  bme: { light: '#963B89', dark: '#D98BCB' },
  bce: { light: '#537728', dark: '#A5CA6D' },
}

const FALLBACK_COLOR: SubjectColorPair = {
  light: '#315F9B',
  dark: '#90AFE5',
}

const PAPER: Record<ThemeMode, string> = {
  light: '#F5F8FC',
  dark: '#101A33',
}

const OUTLINE: Record<ThemeMode, string> = {
  light: '#D5DFEB',
  dark: '#2B3A59',
}

export function getSubjectAccent(
  subjectId: string,
  theme: ThemeMode = 'light',
): string {
  return (SUBJECT_COLORS[subjectId] ?? FALLBACK_COLOR)[theme]
}

export function getSubjectColorTokens(
  subjectId: string,
  theme: ThemeMode = 'light',
): SubjectColorTokens {
  const accent = getSubjectAccent(subjectId, theme)
  const tintStrength = theme === 'dark' ? '16%' : '6%'
  const borderStrength = theme === 'dark' ? '42%' : '32%'

  return {
    accent,
    surface: `color-mix(in srgb, ${accent} ${tintStrength}, ${PAPER[theme]})`,
    border: `color-mix(in srgb, ${accent} ${borderStrength}, ${OUTLINE[theme]})`,
  }
}

export const SEMESTER_ACCENTS: Record<2 | 3, SubjectColorPair> = {
  3: { light: '#27374D', dark: '#CBD5E1' },
  2: { light: '#4E5B6E', dark: '#9FB0C7' },
}

export function getSemesterAccent(
  semester: 2 | 3,
  theme: ThemeMode = 'light',
): string {
  return SEMESTER_ACCENTS[semester][theme]
}
