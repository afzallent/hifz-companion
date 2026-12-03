import { getDb } from '../../../db/sqlite'
import { hashPassword } from '../../../utils/password'
import { createStudentToken, getAuthCookieOptions, STUDENT_COOKIE, TEACHER_COOKIE } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ username?: string; name?: string; password?: string }>(event)
  const username = String(body?.username || '').trim().toLowerCase()
  const name = String(body?.name || '').trim() || username
  const password = String(body?.password || '')

  if (username.length < 3 || password.length < 4) {
    throw createError({ statusCode: 400, statusMessage: 'Username (min 3 chars) and password (min 4 chars) required' })
  }

  const db = getDb()
  const existing = db.prepare('SELECT id FROM students WHERE username = ?').get(username)
  if (existing) {
    throw createError({ statusCode: 409, statusMessage: 'Username already taken' })
  }

  const passwordHash = hashPassword(password)
  const result = db
    .prepare("INSERT INTO students (teacher_id, username, name, password_hash, track, ustad_approved_nazira) VALUES (NULL, ?, ?, ?, 'nazira', 0)")
    .run(username, name, passwordHash)

  const studentId = Number(result.lastInsertRowid)
  const token = createStudentToken(event, { studentId, teacherId: null, username, name })
  deleteCookie(event, TEACHER_COOKIE, { path: '/' })
  setCookie(event, STUDENT_COOKIE, token, getAuthCookieOptions(event))

  return {
    role: 'student' as const,
    user: { studentId, teacherId: null, username, name, track: 'nazira' as const, ustadApprovedNazira: false },
  }
})
