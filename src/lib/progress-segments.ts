import { getSubjectProgress } from './metrics'
import {
  RING_COLORS,
  TICK_COLUMNS,
  TICK_COLUMN_LABELS,
  type SubjectRecord,
  type ThemeMode,
  type TickColumn,
} from '../types/tracker'

export interface ProgressSegment {
  key: TickColumn
  label: string
  value: number
  color: string
}

function getColumnColor(
  _subjectId: string,
  column: TickColumn,
  _theme: ThemeMode,
): string {
  if (column === 'studied' || column === 'pyqs') {
    return 'var(--ink-disc)'
  }
  return RING_COLORS[column]
}

export function getSubjectProgressSegments(
  subject: SubjectRecord,
  theme: ThemeMode = 'light',
): ProgressSegment[] {
  const count = subject.units.length

  return TICK_COLUMNS.map((key) => {
    const done = subject.units.reduce(
      (total, unit) => total + (unit[key] ? 1 : 0),
      0,
    )

    return {
      key,
      label: TICK_COLUMN_LABELS[key],
      value: count === 0 ? 0 : Math.round((done / count) * 100),
      color: getColumnColor(subject.id, key, theme),
    }
  })
}

/** Sort the comparison view by the least exam-ready subject first. */
export function sortSubjectsWeakestFirst(
  subjects: readonly SubjectRecord[],
): SubjectRecord[] {
  return [...subjects].sort((a, b) => {
    const progressA = getSubjectProgress(a)
    const progressB = getSubjectProgress(b)

    return (
      progressA.examReadyPercent - progressB.examReadyPercent ||
      progressA.masteryPercent - progressB.masteryPercent ||
      a.name.localeCompare(b.name)
    )
  })
}
