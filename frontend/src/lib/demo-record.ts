import type { Patient, Turn, Visit } from "@/lib/api"

const STORAGE_KEY = "clinical-notes.demo-records.v1"
export const SAMPLE_CLIENT = "sample"
export const MAX_DEMO_SESSIONS = 50
export const NO_DEMO_VISITS: Visit[] = []

export interface DemoRecords {
  clients: Patient[]
  sessions: Record<string, Visit[]>
}

export function readDemoRecords(): DemoRecords {
  const empty = { clients: [], sessions: {} }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return empty
    const saved = JSON.parse(raw) as DemoRecords
    if (!Array.isArray(saved.clients) || !saved.sessions) return empty
    return { clients: saved.clients, sessions: saved.sessions }
  } catch {
    return empty
  }
}

export function saveDemoRecords(records: DemoRecords) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
}

export function localDate() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return [year, month, day].join("-")
}

const SCRIPT: [speaker: string, text: string][] = [
  ["Clinician", "What did you want to cover today?"],
  ["Client", "I wanted to check in on the routine we talked about last time."],
  ["Clinician", "How did that go since we last met?"],
  ["Client", "I kept a short log on weekdays. I'd like to make it easier to keep up on weekends."],
  ["Clinician", "Let's review the log together at your next session."],
]

export const DEMO_TURNS: Turn[] = SCRIPT.map(([speaker, text], index) => ({
  line: index + 1,
  speaker,
  text,
}))

export function createDemoVisit(visitType: string, number: number): Visit {
  return {
    id: ["demo", crypto.randomUUID(), number].join("-"),
    date: localDate(),
    visit_type: visitType,
    clinician: "Demo clinician",
    turns: DEMO_TURNS,
  }
}
