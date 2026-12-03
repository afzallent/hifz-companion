import { getDb } from '../../db/sqlite'
import { requireTeacher } from '../../utils/auth'

export default defineEventHandler((event) => {
  const teacher = requireTeacher(event)
  const query = getQuery(event)
  const studentId = query.studentId ? Number(query.studentId) : null

  const db = getDb()
  const sql = studentId
    ? `SELECT p.*, s.name AS student_name, s.username AS student_username
       FROM progress_logs p
       JOIN students s ON s.id = p.student_id
       WHERE s.teacher_id = ? AND s.id = ?
       ORDER BY p.created_at DESC
       LIMIT 150`
    : `SELECT p.*, s.name AS student_name, s.username AS student_username
       FROM progress_logs p
       JOIN students s ON s.id = p.student_id
       WHERE s.teacher_id = ?
       ORDER BY p.created_at DESC
       LIMIT 150`

  const rows = studentId ? db.prepare(sql).all(teacher.teacherId, studentId) : db.prepare(sql).all(teacher.teacherId)
  return { logs: rows }
})
