import { getDb } from '../../db/sqlite'
import { requireStudent } from '../../utils/auth'

export default defineEventHandler((event) => {
  const student = requireStudent(event)
  const db = getDb()
  const rows = db
    .prepare('SELECT * FROM progress_logs WHERE student_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(student.studentId)
  return { logs: rows }
})
