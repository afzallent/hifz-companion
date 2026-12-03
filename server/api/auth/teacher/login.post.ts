import { getDb } from '../../../db/sqlite'
import { verifyPassword } from '../../../utils/password'
import { createTeacherToken, getAuthCookieOptions, TEACHER_COOKIE, STUDENT_COOKIE } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ username?: string; password?: string }>(event)
  const username = String(body?.username || '').trim().toLowerCase()
  const password = String(body?.password || '')

  const db = getDb()
  const row = db
    .prepare('SELECT id, username, name, password_hash FROM teachers WHERE username = ?')
    .get(username) as { id: number; username: string; name: string; password_hash: string } | undefined

  if (!row || !verifyPassword(password, row.password_hash)) {
    throw createError({ statusCode: 401, statusMessage: 'Invalid teacher username or password' })
  }

  const token = createTeacherToken(event, { teacherId: row.id, username: row.username, name: row.name })
  deleteCookie(event, STUDENT_COOKIE, { path: '/' })
  setCookie(event, TEACHER_COOKIE, token, getAuthCookieOptions(event))

  return { role: 'teacher' as const, user: { teacherId: row.id, username: row.username, name: row.name } }
})
