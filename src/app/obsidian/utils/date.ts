import { padLefZero } from './general'

export interface CurrentTimeType {
  year: string | number
  month: string | number
  day: string | number
  hours: string | number
  minutes: string | number
  seconds: string | number
  time: string | number
  week: string | number
  empty: string
  task: string
}
export function formatDate(date: Date): CurrentTimeType {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`
  const day = `${date.getDate()}`
  const hours = `${date.getHours()}`
  const minutes = `${date.getMinutes()}`
  const seconds = `${date.getSeconds()}`
  const week = `${getWeek(date)}`
  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    time: `${year}-${month.length === 1 ? padLefZero(month) : month}-${day.length === 1 ? padLefZero(day) : day}`,
    week: `${year}-W-${week}`,
    empty: `${year}${month}${day}${hours}${minutes}${seconds}`,
    task: 'task',
  }
}

/**
 * ISO 8601 week number ("01".."53").
 *
 * The previous version started counting at the Monday of the week containing
 * Jan 1, which is not ISO: week 1 is the week that contains Jan 4, so the last
 * days of December can belong to week 1 of the next year and the first days of
 * January to week 52/53 of the previous one (#51).
 */
export function getWeek(date: Date): string {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  // Monday = 1 … Sunday = 7
  const day = target.getUTCDay() || 7
  // Move to the Thursday of the current week; its year is the ISO week-year.
  target.setUTCDate(target.getUTCDate() + 4 - day)

  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)

  return String(week).padStart(2, '0')
}
