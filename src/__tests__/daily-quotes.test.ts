import { describe, expect, it } from 'vitest'
import { DAILY_QUOTES, getDailyQuote } from '../data/dailyQuotes'

describe('dailyQuotes', () => {
  it('returns the same quote for the same local calendar day and refreshes on the next day', () => {
    const day1a = getDailyQuote('2026-12-30')
    const day1b = getDailyQuote('2026-12-30')
    const day2 = getDailyQuote('2026-12-31')
    expect(day1a).toEqual(day1b)
    expect(day2).not.toEqual(day1a)
  })

  it('cycles across Michael Jordan, Elon Musk, and Andrew Tate', () => {
    const authors = new Set(DAILY_QUOTES.map((q) => q.author))
    expect(authors).toEqual(new Set(['Michael Jordan', 'Elon Musk', 'Andrew Tate']))
  })
})
