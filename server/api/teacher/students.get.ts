import { getDb } from '../../db/sqlite'
import { requireTeacher } from '../../utils/auth'

export default defineEventHandler((event) => {
  const teacher = requireTeacher(event)
  const db = getDb()
  const rows = db
    .prepare(
      `SELECT s.id, s.username, s.name, s.track, s.ustad_approved_nazira, s.created_at,
        (SELECT COUNT(*) FROM assignments a WHERE a.student_id = s.id AND a.status != 'completed') AS open_assignments,
        (SELECT COUNT(*) FROM progress_logs p WHERE p.student_id = s.id) AS total_logs
       FROM students s
       WHERE s.teacher_id = ?
       ORDER BY s.created_at DESC`
    )
    .all(teacher.teacherId)

  return { students: rows }
})
