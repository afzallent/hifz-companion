import { TEACHER_COOKIE, STUDENT_COOKIE } from '../../utils/auth'

export default defineEventHandler((event) => {
  deleteCookie(event, TEACHER_COOKIE, { path: '/' })
  deleteCookie(event, STUDENT_COOKIE, { path: '/' })
  return { ok: true }
})
