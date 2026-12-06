import type { LocalDateTime } from '../types'

export function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

export function isValidDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || year < 1 || year > 9999 || !Number.isInteger(month) || month < 1 || month > 12) return false
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return Number.isInteger(day) && day >= 1 && day <= days[month - 1]
}

function daysBeforeYear(year: number): number {
  const previous = year - 1
  return previous * 365 + Math.floor(previous / 4) - Math.floor(previous / 100) + Math.floor(previous / 400)
}

/** Numeric Gregorian calendar arithmetic; no Date parsing or host timezone. */
export function localSeconds(value: LocalDateTime): number {
  const { year, month, day } = value.date
  const beforeMonth = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
  const days = daysBeforeYear(year) - daysBeforeYear(1970) + beforeMonth[month - 1]
    + (month > 2 && isLeapYear(year) ? 1 : 0) + day - 1
  return days * 86400 + value.time.hour * 3600 + value.time.minute * 60
    + (value.time.precision === 'second' ? value.time.second : 0)
}
