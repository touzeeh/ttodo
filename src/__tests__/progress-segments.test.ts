import { describe, expect, it } from 'vitest'
import { createInitialSeedData } from '../data/seed'
import {
  getSubjectProgressSegments,
  sortSubjectsWeakestFirst,
} from '../lib/progress-segments'
import { getSubjectAccent, getSubjectColorTokens } from '../lib/subject-colors'
import { SUBJECT_BLUEPRINTS } from '../data/seed'
import { RING_COLORS } from '../types/tracker'

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '')
  return [0, 2, 4].map((index) => Number.parseInt(value.slice(index, index + 2), 16)) as [
    number,
    number,
    number,
  ]
}

function mixHex(foreground: string, background: string, amount: number): string {
  const fg = hexToRgb(foreground)
  const bg = hexToRgb(background)
  const channels = fg.map((channel, index) =>
    Math.round(channel * amount + bg[index] * (1 - amount)),
  )
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => channel / 255).map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastRatio(a: string, b: string): number {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

describe('subject color system', () => {
  it('assigns a distinct stable color to all ten starting subjects', () => {
    const subjects = createInitialSeedData('light').subjects
    const lightColors = subjects.map((subject) =>
      getSubjectAccent(subject.id, 'light'),
    )
    const darkColors = subjects.map((subject) =>
      getSubjectAccent(subject.id, 'dark'),
    )

    expect(new Set(lightColors).size).toBe(10)
    expect(new Set(darkColors).size).toBe(10)
    expect(getSubjectAccent('custom-subject', 'light')).not.toBe('')
  })

  it('uses separate surface and border tints in each theme', () => {
    const light = getSubjectColorTokens('oopm', 'light')
    const dark = getSubjectColorTokens('oopm', 'dark')

    expect(light.accent).not.toBe(dark.accent)
    expect(light.surface).toContain('#F5F8FC')
    expect(dark.surface).toContain('#101A33')
    expect(light.border).not.toBe(dark.border)
  })

  it('keeps each subject heading color at WCAG AA on its tinted card', () => {
    for (const { id } of SUBJECT_BLUEPRINTS) {
      const lightAccent = getSubjectAccent(id, 'light')
      const lightSurface = mixHex(lightAccent, '#F5F8FC', 0.06)
      const darkAccent = getSubjectAccent(id, 'dark')
      const darkSurface = mixHex(darkAccent, '#101A33', 0.16)

      expect(contrastRatio(lightAccent, lightSurface), `${id} light`).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(darkAccent, darkSurface), `${id} dark`).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('segmented subject progress', () => {
  it('keeps the five revision segments on their existing ring colors', () => {
    const subject = createInitialSeedData('light').subjects.find(
      (entry) => entry.id === 'maths-2',
    )!
    const segments = getSubjectProgressSegments(subject, 'light')

    expect(segments).toHaveLength(7)
    expect(segments.map((segment) => segment.key)).toEqual([
      'studied',
      'r1',
      'r2',
      'r3',
      'r4',
      'r5',
      'pyqs',
    ])
    expect(segments.find((segment) => segment.key === 'studied')?.value).toBe(100)
    expect(segments.find((segment) => segment.key === 'r1')?.value).toBe(40)
    expect(segments.find((segment) => segment.key === 'r1')?.color).toBe(
      RING_COLORS.r1,
    )
    expect(segments.find((segment) => segment.key === 'r5')?.color).toBe(
      RING_COLORS.r5,
    )
  })

  it('returns zero for each segment when a subject has no units', () => {
    const subject = {
      ...createInitialSeedData('light').subjects[0],
      units: [],
    }

    expect(getSubjectProgressSegments(subject)).toHaveLength(7)
    expect(getSubjectProgressSegments(subject).every((segment) => segment.value === 0)).toBe(
      true,
    )
  })
})

describe('weakest-first comparison order', () => {
  it('sorts by exam-ready progress without changing the stored order', () => {
    const subjects = createInitialSeedData('light').subjects
    const sorted = sortSubjectsWeakestFirst(subjects)

    expect(sorted.map((subject) => subject.id).slice(0, 3)).toEqual([
      'digital-system',
      'data-structures',
      'discrete-maths',
    ])
    expect(subjects[0].id).toBe('data-structures')
  })
})
