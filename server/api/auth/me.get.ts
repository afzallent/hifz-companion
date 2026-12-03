import { getTeacherSession, getStudentSession } from '../../utils/auth'
import { getDb } from '../../db/sqlite'

export default defineEventHandler((event) => {
  const db = getDb()
  const teacher = getTeacherSession(event)
  if (teacher) {
    const tRow = db
      .prepare('SELECT default_locale FROM teachers WHERE id = ?')
      .get(teacher.teacherId) as { default_locale?: string } | undefined
    return {
      role: 'teacher' as const,
      user: { ...teacher, defaultLocale: tRow?.default_locale || 'en' },
    }
  }
  const student = getStudentSession(event)
  if (student) {
    const row = db
      .prepare(
        `SELECT s.id, s.teacher_id, s.username, s.name, s.track, s.ustad_approved_nazira,
                COALESCE(t.default_locale, 'en') AS default_locale
         FROM students s
         LEFT JOIN teachers t ON t.id = s.teacher_id
         WHERE s.id = ?`
      )
      .get(student.studentId) as
      | {
          id: number
          teacher_id: number | null
          username: string
          name: string
          track: 'nazira' | 'hifz'
          ustad_approved_nazira: number
          default_locale: string
        }
      | undefined
    if (row) {
      return {
        role: 'student' as const,
        user: {
          studentId: row.id,
          teacherId: row.teacher_id,
          username: row.username,
          name: row.name,
          track: row.track,
          ustadApprovedNazira: Boolean(row.ustad_approved_nazira),
          defaultLocale: row.default_locale || 'en',
        },
      }
    }
  }
  return { role: 'guest' as const, user: null }
})
