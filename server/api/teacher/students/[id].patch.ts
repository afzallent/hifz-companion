import { getDb } from '../../../db/sqlite'
import { requireTeacher } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  const teacher = requireTeacher(event)
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody<{ track?: 'nazira' | 'hifz'; ustadApprovedNazira?: boolean }>(event)

  if (!id) throw createError({ statusCode: 400, statusMessage: 'Invalid student id' })

  const db = getDb()
  const track = body?.track === 'hifz' ? 'hifz' : 'nazira'
  const approved = body?.ustadApprovedNazira ? 1 : 0

  db.prepare('UPDATE students SET track = ?, ustad_approved_nazira = ? WHERE id = ? AND teacher_id = ?').run(
    track,
    approved,
    id,
    teacher.teacherId
  )
  return { ok: true }
})
