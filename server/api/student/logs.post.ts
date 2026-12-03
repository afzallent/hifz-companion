import { getDb } from '../../db/sqlite'
import { requireStudent } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const student = requireStudent(event)
  const body = await readBody<{
    assignmentId?: number | null
    mode?: 'nazira' | 'sabaq' | 'daura'
    surah?: number
    fromAyah?: number
    toAyah?: number
    recitedCount?: number
    mistakesCount?: number
    hintsUsed?: number
    durationMs?: number
    passed?: boolean
    summary?: unknown
  }>(event)

  const mode = body?.mode === 'sabaq' || body?.mode === 'daura' ? body.mode : 'nazira'
  const surah = Number(body?.surah) || 1
  const fromAyah = Math.max(1, Number(body?.fromAyah) || 1)
  const toAyah = Math.max(fromAyah, Number(body?.toAyah) || fromAyah)
  const recitedCount = Math.max(0, Number(body?.recitedCount) || 0)
  const mistakesCount = Math.max(0, Number(body?.mistakesCount) || 0)
  const hintsUsed = Math.max(0, Number(body?.hintsUsed) || 0)
  const durationMs = Math.max(0, Number(body?.durationMs) || 0)
  const passed = body?.passed ? 1 : 0
  const assignmentId = body?.assignmentId ? Number(body.assignmentId) : null
  const summaryJson = body?.summary ? JSON.stringify(body.summary) : null

  const db = getDb()
  const res = db
    .prepare(
      `INSERT INTO progress_logs (student_id, assignment_id, mode, surah, from_ayah, to_ayah, recited_count, mistakes_count, hints_used, duration_ms, passed, summary_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      student.studentId,
      assignmentId,
      mode,
      surah,
      fromAyah,
      toAyah,
      recitedCount,
      mistakesCount,
      hintsUsed,
      durationMs,
      passed,
      summaryJson
    )

  if (assignmentId && passed) {
    db.prepare(
      "UPDATE assignments SET status = 'completed', completed_at = datetime('now') WHERE id = ? AND student_id = ?"
    ).run(assignmentId, student.studentId)
  } else if (assignmentId) {
    db.prepare("UPDATE assignments SET status = 'in_progress' WHERE id = ? AND student_id = ? AND status = 'assigned'").run(
      assignmentId,
      student.studentId
    )
  }

  return { id: Number(res.lastInsertRowid) }
})
