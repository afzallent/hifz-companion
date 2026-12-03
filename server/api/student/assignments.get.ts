import { getDb } from '../../db/sqlite'
import { requireStudent } from '../../utils/auth'

export default defineEventHandler((event) => {
  const student = requireStudent(event)
  const db = getDb()
  const rows = db
    .prepare(
      `SELECT a.*, t.name AS teacher_name
       FROM assignments a
       JOIN teachers t ON t.id = a.teacher_id
       WHERE a.student_id = ?
       ORDER BY CASE WHEN a.status = 'completed' THEN 1 ELSE 0 END, a.created_at DESC`
    )
    .all(student.studentId)

  return { assignments: rows }
})
