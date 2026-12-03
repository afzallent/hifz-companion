import { getDb } from '../../db/sqlite'
import { requireTeacher } from '../../utils/auth'

export default defineEventHandler((event) => {
  const teacher = requireTeacher(event)
  const db = getDb()
  const rows = db
    .prepare(
      `SELECT a.*, s.name AS student_name, s.username AS student_username
       FROM assignments a
       JOIN students s ON s.id = a.student_id
       WHERE a.teacher_id = ?
       ORDER BY a.created_at DESC
       LIMIT 100`
    )
    .all(teacher.teacherId)

  return { assignments: rows }
})
