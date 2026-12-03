import { getDb } from '../../db/sqlite'
import { requireTeacher } from '../../utils/auth'
import { hashPassword } from '../../utils/password'

export default defineEventHandler(async (event) => {
  const teacher = requireTeacher(event)
  const body = await readBody<{
    username?: string
    name?: string
    password?: string
    track?: 'nazira' | 'hifz'
  }>(event)

  const username = String(body?.username || '').trim().toLowerCase()
  const name = String(body?.name || '').trim() || username
  const password = String(body?.password || '')
  const track = body?.track === 'hifz' ? 'hifz' : 'nazira'

  if (username.length < 3 || password.length < 4) {
    throw createError({ statusCode: 400, statusMessage: 'Student username (min 3) and password (min 4) required' })
  }

  const db = getDb()
  const existing = db.prepare('SELECT id FROM students WHERE username = ?').get(username)
  if (existing) {
    throw createError({ statusCode: 409, statusMessage: 'Student username already exists' })
  }

  const res = db
    .prepare(
      'INSERT INTO students (teacher_id, username, name, password_hash, track, ustad_approved_nazira) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(teacher.teacherId, username, name, hashPassword(password), track, track === 'hifz' ? 1 : 0)

  return { id: Number(res.lastInsertRowid), username, name, track }
})
