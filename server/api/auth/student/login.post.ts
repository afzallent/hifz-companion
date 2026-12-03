import { getDb } from '../../../db/sqlite'
import { verifyPassword } from '../../../utils/password'
import { createStudentToken, getAuthCookieOptions, STUDENT_COOKIE, TEACHER_COOKIE } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ username?: string; password?: string }>(event)
  const username = String(body?.username || '').trim().toLowerCase()
  const password = String(body?.password || '')

  const db = getDb()
  const row = db
    .prepare('SELECT id, teacher_id, username, name, password_hash, track, ustad_approved_nazira FROM students WHERE username = ?')
    .get(username) as
    | {
        id: number
        teacher_id: number | null
        username: string
        name: string
        password_hash: string
        track: 'nazira' | 'hifz'
        ustad_approved_nazira: number
      }
    | undefined

  if (!row || !verifyPassword(password, row.password_hash)) {
    throw createError({ statusCode: 401, statusMessage: 'Invalid student username or password' })
  }

  const token = createStudentToken(event, {
    studentId: row.id,
    teacherId: row.teacher_id,
    username: row.username,
    name: row.name,
  })
  deleteCookie(event, TEACHER_COOKIE, { path: '/' })
  setCookie(event, STUDENT_COOKIE, token, getAuthCookieOptions(event))

  return {
    role: 'student' as const,
    user: {
      studentId: row.id,
      teacherId: row.teacher_id,
      username: row.username,
      name: row.name,
      track: row.track,
      ustadApprovedNazira: Boolean(row.ustad_approved_nazira),
    },
  }
})
