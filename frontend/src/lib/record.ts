import { getPatient, getVisit, getVisits, type Patient, type Visit, type VisitSummary } from "@/lib/api"

/** Stable loaders for `useRequest` (keys are ignored where the endpoint takes no argument). */
export const loadPatient = (): Promise<Patient> => getPatient()
export const loadVisits = (): Promise<VisitSummary[]> => getVisits()
export const loadVisit = (id: string): Promise<Visit> => getVisit(id)

/** Loaded visits, kept for the session so switching back to a visit is instant. */
export const visitCache = new Map<string, Visit>()

/** "visit-03" → "Visit 3". Falls back to the raw ID for any other shape. */
export function visitLabel(id: string): string {
  const match = /(\d+)$/.exec(id)
  return match ? `${id.startsWith("demo-") ? "Demo session" : "Visit"} ${Number(match[1])}` : id
}

/** Short form for tags and compact headers: "visit-03" → "V3". */
export function visitShortLabel(id: string): string {
  const match = /(\d+)$/.exec(id)
  return match ? `${id.startsWith("demo-") ? "S" : "V"}${Number(match[1])}` : id
}

const sessionDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })

export function formatDate(date: string): string {
  return sessionDate.format(new Date(date))
}

/** Sorted line numbers as compact ranges: [13, 14, 20] → "L13–14, 20". */
export function formatLines(lines: number[]): string {
  const sorted = [...new Set(lines)].sort((a, b) => a - b)
  const ranges: string[] = []
  for (let i = 0; i < sorted.length; ) {
    let j = i
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++
    ranges.push(i === j ? `${sorted[i]}` : `${sorted[i]}–${sorted[j]}`)
    i = j + 1
  }
  return ranges.length > 0 ? `L${ranges.join(", ")}` : ""
}

/** Whole years between an ISO date of birth and today. */
export function ageFrom(dob: string, today = new Date()): number {
  const [y, m, d] = dob.split("-").map(Number)
  let age = today.getFullYear() - y
  const beforeBirthday = today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)
  if (beforeBirthday) age -= 1
  return age
}

/** Most recent first. ISO dates sort lexically. */
export function newestFirst(visits: VisitSummary[]): VisitSummary[] {
  return [...visits].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}
