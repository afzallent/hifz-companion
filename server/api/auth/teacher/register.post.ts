import { getDb } from '../../../db/sqlite'
import { hashPassword } from '../../../utils/password'
import { createTeacherToken, getAuthCookieOptions, TEACHER_COOKIE, STUDENT_COOKIE } from '../../../utils/auth'

const VALID_LOCALES = new Set(['en', 'ur', 'bn', 'ml', 'ta', 'ar'])

export default defineEventHandler(async (event) => {
  const body = await readBody<{ username?: string; name?: string; password?: string; defaultLocale?: string }>(event)
  const username = String(body?.username || '').trim().toLowerCase()
  const name = String(body?.name || '').trim() || username
  const password = String(body?.password || '')
  const defaultLocale = VALID_LOCALES.has(String(body?.defaultLocale)) ? String(body?.defaultLocale) : 'en'

  if (username.length < 3 || password.length < 4) {
    throw createError({ statusCode: 400, statusMessage: 'Username (min 3 chars) and password (min 4 chars) required' })
  }

  const db = getDb()
  const existing = db.prepare('SELECT id FROM teachers WHERE username = ?').get(username)
  if (existing) {
    throw createError({ statusCode: 409, statusMessage: 'Teacher username already exists' })
  }

  const passwordHash = hashPassword(password)
  const result = db
    .prepare('INSERT INTO teachers (username, name, password_hash, default_locale) VALUES (?, ?, ?, ?)')
    .run(username, name, passwordHash, defaultLocale)

  const teacherId = Number(result.lastInsertRowid)
  const token = createTeacherToken(event, { teacherId, username, name })
  deleteCookie(event, STUDENT_COOKIE, { path: '/' })
  setCookie(event, TEACHER_COOKIE, token, getAuthCookieOptions(event))

  return { role: 'teacher' as const, user: { teacherId, username, name, defaultLocale } }
})
