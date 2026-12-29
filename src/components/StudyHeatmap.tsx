import { Flame, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatShortDate } from '../lib/dates'
import type { SubjectRecord, ThemeMode } from '../types/tracker'
import { getStudyHeatmapData } from '../utils/forgettingCurve'

interface StudyHeatmapProps {
  subjects: readonly SubjectRecord[]
  today: string
  theme: ThemeMode
}

export function StudyHeatmap({ subjects, today, theme }: StudyHeatmapProps) {
  const [hovered, setHovered] = useState<{ date: string; count: number } | null>(null)
  const data = useMemo(
    () => getStudyHeatmapData(subjects, today, 12),
    [subjects, today],
  )

  const weeks = useMemo(() => {
    const out: Array<typeof data.days> = []
    for (let i = 0; i < data.days.length; i += 7) {
      out.push(data.days.slice(i, i + 7))
    }
    return out
  }, [data])

  const colorForCount = (count: number): string => {
    if (theme === 'dark') {
      if (count === 0) return 'rgba(45,61,95,0.48)'
      if (count <= 2) return '#1E4E79'
      if (count <= 5) return '#2F6FD6'
      return '#65B8E8'
    }
    if (count === 0) return 'rgba(210,221,243,0.52)'
    if (count <= 2) return '#9CC3F7'
    if (count <= 5) return '#5B9BEF'
    return '#176B9A'
  }

  return (
    <section
      aria-labelledby="heatmap-heading"
      className="bento-glass mt-6 rounded-3xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2
            id="heatmap-heading"
            className="font-display text-xl font-bold tracking-tight text-ink"
          >
            Study activity
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
            {hovered
              ? `${formatShortDate(hovered.date, true)}: ${hovered.count} ${hovered.count === 1 ? 'revision' : 'revisions'}`
              : `${data.totalRevisions} revisions logged across the past 12 weeks`}
          </p>
        </div>

        <div className="flex items-center gap-4 tabular-nums">
          <div className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <Flame className="size-4 text-amber-500" aria-hidden="true" />
            <span>{data.currentStreak}d</span>
            <span className="text-xs font-medium text-ink-muted">streak</span>
          </div>
          <div className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <Trophy className="size-4 text-sky-500" aria-hidden="true" />
            <span>{data.longestStreak}d</span>
            <span className="text-xs font-medium text-ink-muted">best</span>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-5 md:grid-cols-[auto_1fr] md:items-center">
        <div className="w-full max-w-[348px]">
          <div className="overflow-x-auto pb-1">
            <div
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${weeks.length}, minmax(20px, 1fr))`,
              }}
            >
              {weeks.map((week, wi) => (
                <div key={wi} className="grid grid-rows-7 gap-1.5">
                  {week.map((day) => (
                    <button
                      key={day.date}
                      type="button"
                      onMouseEnter={() => setHovered(day)}
                      onFocus={() => setHovered(day)}
                      onClick={() => setHovered(day)}
                      aria-label={`${formatShortDate(day.date)}: ${day.count} revisions`}
                      className="aspect-square min-h-[20px] w-full rounded-[5px] transition-transform hover:scale-110"
                      style={{ backgroundColor: colorForCount(day.count) }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-2 flex items-center justify-end gap-1.5 text-[11px] text-ink-muted">
            <span>Less</span>
            {[0, 2, 4, 7].map((lvl) => (
              <span
                key={lvl}
                className="size-3 rounded-[3px]"
                style={{ backgroundColor: colorForCount(lvl) }}
                aria-hidden="true"
              />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 border-t border-line pt-4 tabular-nums md:grid-cols-1 md:border-l md:border-t-0 md:pl-6 md:pt-0">
          <div>
            <span className="text-[11px] font-medium text-ink-muted">Total (12w)</span>
            <p className="font-numeric text-2xl font-bold text-ink">{data.totalRevisions}</p>
          </div>
          <div>
            <span className="text-[11px] font-medium text-ink-muted">Current streak</span>
            <p className="font-numeric text-2xl font-bold text-ink">{data.currentStreak}d</p>
          </div>
          <div>
            <span className="text-[11px] font-medium text-ink-muted">Longest streak</span>
            <p className="font-numeric text-2xl font-bold text-ink">{data.longestStreak}d</p>
          </div>
        </div>
      </div>
    </section>
  )
}
