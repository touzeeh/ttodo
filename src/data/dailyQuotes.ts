export interface DailyQuote {
  text: string
  author: 'Michael Jordan' | 'Elon Musk' | 'Andrew Tate'
}

export const DAILY_QUOTES: readonly DailyQuote[] = [
  {
    text: 'If you do the work, you get rewarded. There are no shortcuts in life.',
    author: 'Michael Jordan',
  },
  {
    text: 'Persistence is very important. You should not give up unless you are forced to give up.',
    author: 'Elon Musk',
  },
  {
    text: "I don't need to be motivated because I'm a disciplined person.",
    author: 'Andrew Tate',
  },
  {
    text: 'Everybody has talent, but ability takes hard work.',
    author: 'Michael Jordan',
  },
  {
    text: 'When something is important enough, you do it even if the odds are not in your favor.',
    author: 'Elon Musk',
  },
  {
    text: 'Discipline is doing what you hate to do, but doing it like you love it.',
    author: 'Andrew Tate',
  },
  {
    text: 'If you quit once, it becomes a habit. Never quit.',
    author: 'Michael Jordan',
  },
  {
    text: 'Most people can learn a lot more than they think they can.',
    author: 'Elon Musk',
  },
  {
    text: "Confidence isn't fake; it's built through hard work and results.",
    author: 'Andrew Tate',
  },
  {
    text: "I can accept failure, everyone fails at something. But I can't accept not trying.",
    author: 'Michael Jordan',
  },
  {
    text: 'I think it is important to reason from first principles rather than by analogy.',
    author: 'Elon Musk',
  },
  {
    text: 'Absolute focus means ignoring everything that is not the mission.',
    author: 'Andrew Tate',
  },
] as const

/**
 * Deterministically picks one quote per local calendar day (YYYY-MM-DD),
 * refreshing automatically at local midnight without any network calls.
 */
export function getDailyQuote(todayIso: string): DailyQuote {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayIso)
  if (!match) return DAILY_QUOTES[0]
  const y = Number(match[1])
  const m = Number(match[2])
  const d = Number(match[3])
  const daySerial = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
  const index = ((daySerial % DAILY_QUOTES.length) + DAILY_QUOTES.length) % DAILY_QUOTES.length
  return DAILY_QUOTES[index]
}
