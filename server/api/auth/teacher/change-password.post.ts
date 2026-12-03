import { getDb } from '../../../db/sqlite'
import { requireTeacher } from '../../../utils/auth'
import { hashPassword, verifyPassword } from '../../../utils/password'

export default defineEventHandler(async (event) => {
  const teacher = requireTeacher(event)
  const body = await readBody<{ currentPassword?: string; newPassword?: string }>(event)

  const currentPassword = String(body?.currentPassword || '')
  const newPassword = String(body?.newPassword || '')

  if (newPassword.length < 4) {
    throw createError({ statusCode: 400, statusMessage: 'New password must be at least 4 characters' })
  }

  const db = getDb()
  const row = db
    .prepare('SELECT id, password_hash FROM teachers WHERE id = ?')
    .get(teacher.teacherId) as { id: number; password_hash: string } | undefined

  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    throw createError({ statusCode: 401, statusMessage: 'Current password is incorrect' })
  }

  db.prepare('UPDATE teachers SET password_hash = ? WHERE id = ?').run(
    hashPassword(newPassword),
    teacher.teacherId
  )

  return { ok: true }
})
