import { getDb } from '../../db/sqlite'
import { requireTeacher } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const teacher = requireTeacher(event)
  const body = await readBody<{
    studentId?: number
    mode?: 'nazira' | 'sabaq' | 'daura'
    surah?: number
    fromAyah?: number
    toAyah?: number
    repeats?: number
    notes?: string
  }>(event)

  const studentId = Number(body?.studentId)
  const mode = body?.mode === 'sabaq' || body?.mode === 'daura' ? body.mode : 'nazira'
  const surah = Number(body?.surah) || 1
  const fromAyah = Math.max(1, Number(body?.fromAyah) || 1)
  const toAyah = Math.max(fromAyah, Number(body?.toAyah) || fromAyah)
  const repeats = Math.max(1, Number(body?.repeats) || 5)
  const notes = body?.notes ? String(body.notes).trim() : null

  const db = getDb()
  const student = db
    .prepare('SELECT id FROM students WHERE id = ? AND teacher_id = ?')
    .get(studentId, teacher.teacherId)
  if (!student) {
    throw createError({ statusCode: 404, statusMessage: 'Student not found' })
  }

  const res = db
    .prepare(
      `INSERT INTO assignments (teacher_id, student_id, mode, surah, from_ayah, to_ayah, repeats, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(teacher.teacherId, studentId, mode, surah, fromAyah, toAyah, repeats, notes)

  return { id: Number(res.lastInsertRowid) }
})
