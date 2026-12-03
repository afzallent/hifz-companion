import { createHmac, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'

export const TEACHER_COOKIE = 'hifz_teacher_session'
export const STUDENT_COOKIE = 'hifz_student_session'

export interface TeacherSession {
  role: 'teacher'
  teacherId: number
  username: string
  name: string
}

export interface StudentSession {
  role: 'student'
  studentId: number
  teacherId: number | null
  username: string
  name: string
}

function signPayload(payloadB64: string, secret: string): string {
  return createHmac('sha256', secret).update(payloadB64).digest('base64url')
}

function createToken(event: H3Event, payloadObj: Record<string, unknown>): string {
  const config = useRuntimeConfig(event)
  const payload = JSON.stringify({
    ...payloadObj,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14, // 14 days
  })
  const payloadB64 = Buffer.from(payload, 'utf-8').toString('base64url')
  const sig = signPayload(payloadB64, String(config.sessionSecret))
  return `${payloadB64}.${sig}`
}

function verifyToken<T>(event: H3Event, token: string | undefined): T | null {
  if (!token || !token.includes('.')) return null
  const [payloadB64, sig] = token.split('.')
  if (!payloadB64 || !sig) return null

  const config = useRuntimeConfig(event)
  const expectedSig = signPayload(payloadB64, String(config.sessionSecret))
  const sigBuf = Buffer.from(sig)
  const expectedBuf = Buffer.from(expectedSig)
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'))
    if (parsed.exp && Date.now() > parsed.exp) return null
    return parsed as T
  } catch {
    return null
  }
}

export function getAuthCookieOptions(event: H3Event) {
  const forwardedProto = getRequestHeader(event, 'x-forwarded-proto')?.split(',')[0]?.trim()
  const isHttps = forwardedProto === 'https' || Boolean((event.node.req.socket as { encrypted?: boolean })?.encrypted)
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isHttps,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  }
}

export function createTeacherToken(event: H3Event, session: Omit<TeacherSession, 'role'>): string {
  return createToken(event, { ...session, role: 'teacher' })
}

export function createStudentToken(event: H3Event, session: Omit<StudentSession, 'role'>): string {
  return createToken(event, { ...session, role: 'student' })
}

export function getTeacherSession(event: H3Event): TeacherSession | null {
  const data = verifyToken<TeacherSession>(event, getCookie(event, TEACHER_COOKIE))
  return data?.role === 'teacher' ? data : null
}

export function getStudentSession(event: H3Event): StudentSession | null {
  const data = verifyToken<StudentSession>(event, getCookie(event, STUDENT_COOKIE))
  return data?.role === 'student' ? data : null
}

export function requireTeacher(event: H3Event): TeacherSession {
  const session = getTeacherSession(event)
  if (!session) {
    throw createError({ statusCode: 401, statusMessage: 'Teacher authentication required' })
  }
  return session
}

export function requireStudent(event: H3Event): StudentSession {
  const session = getStudentSession(event)
  if (!session) {
    throw createError({ statusCode: 401, statusMessage: 'Student authentication required' })
  }
  return session
}
