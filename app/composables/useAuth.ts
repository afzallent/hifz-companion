import { ref, computed } from 'vue'
import { useHifzStore } from '~/composables/useHifzStore'
import { useI18n } from '~/composables/useI18n'

export interface AuthTeacher {
  teacherId: number
  username: string
  name: string
  defaultLocale?: string
}

export interface AuthStudent {
  studentId: number
  teacherId: number | null
  username: string
  name: string
  track: 'nazira' | 'hifz'
  ustadApprovedNazira: boolean
  defaultLocale?: string
}

export interface StudentAssignment {
  id: number
  teacher_id: number
  teacher_name: string
  student_id: number
  mode: 'nazira' | 'sabaq' | 'daura'
  surah: number
  from_ayah: number
  to_ayah: number
  repeats: number
  status: 'assigned' | 'in_progress' | 'completed'
  notes: string | null
  created_at: string
  completed_at: string | null
}

export interface ProgressLogRow {
  id: number
  student_id: number
  student_name?: string
  student_username?: string
  assignment_id: number | null
  mode: 'nazira' | 'sabaq' | 'daura'
  surah: number
  from_ayah: number
  to_ayah: number
  recited_count: number
  mistakes_count: number
  hints_used: number
  duration_ms: number
  passed: number
  created_at: string
}

const role = ref<'teacher' | 'student' | 'guest'>('guest')
const guestEntered = ref(false)
const canAccessPractice = computed(() => role.value !== 'guest' || guestEntered.value)
const teacherUser = ref<AuthTeacher | null>(null)
const studentUser = ref<AuthStudent | null>(null)
const studentAssignments = ref<StudentAssignment[]>([])
const studentLogs = ref<ProgressLogRow[]>([])
const activeAssignmentId = ref<number | null>(null)
let authLoaded = false

export function useAuth() {
  const { profile, updateProfile } = useHifzStore()
  const { applyTeacherDefaultLocale } = useI18n()

  async function refreshAuth() {
    try {
      const res = await $fetch<{ role: 'teacher' | 'student' | 'guest'; user: unknown }>('/api/auth/me')
      role.value = res.role
      if (res.role === 'teacher') {
        const tUser = res.user as AuthTeacher
        teacherUser.value = tUser
        studentUser.value = null
        applyTeacherDefaultLocale(tUser.defaultLocale)
      } else if (res.role === 'student') {
        const stu = res.user as AuthStudent
        studentUser.value = stu
        teacherUser.value = null
        applyTeacherDefaultLocale(stu.defaultLocale)
        updateProfile({
          name: stu.name,
          track: stu.track,
          ustadApprovedNazira: stu.ustadApprovedNazira,
        })
        await loadStudentData()
      } else {
        teacherUser.value = null
        studentUser.value = null
        studentAssignments.value = []
        studentLogs.value = []
        if (profile.value.modelTier !== 'full') {
          updateProfile({ modelTier: 'full' })
        }
      }
    } catch {
      role.value = 'guest'
      if (profile.value.modelTier !== 'full') {
        updateProfile({ modelTier: 'full' })
      }
    } finally {
      authLoaded = true
    }
  }

  async function ensureAuthLoaded() {
    if (!authLoaded) await refreshAuth()
  }

  async function loadStudentData() {
    if (role.value !== 'student') return
    try {
      const [aRes, lRes] = await Promise.all([
        $fetch<{ assignments: StudentAssignment[] }>('/api/student/assignments'),
        $fetch<{ logs: ProgressLogRow[] }>('/api/student/logs'),
      ])
      studentAssignments.value = aRes.assignments || []
      studentLogs.value = lRes.logs || []
    } catch {
      // Offline or unauthenticated
    }
  }

  async function logout() {
    await $fetch('/api/auth/logout', { method: 'POST' })
    role.value = 'guest'
    teacherUser.value = null
    studentUser.value = null
    studentAssignments.value = []
    studentLogs.value = []
    activeAssignmentId.value = null
    if (profile.value.modelTier !== 'full') {
      updateProfile({ modelTier: 'full' })
    }
  }

  async function logStudentProgress(payload: {
    mode: 'nazira' | 'sabaq' | 'daura'
    surah: number
    fromAyah: number
    toAyah: number
    recitedCount: number
    mistakesCount: number
    hintsUsed: number
    durationMs: number
    passed: boolean
  }) {
    if (role.value !== 'student') return
    try {
      await $fetch('/api/student/logs', {
        method: 'POST',
        body: {
          assignmentId: activeAssignmentId.value,
          ...payload,
        },
      })
      await loadStudentData()
    } catch {
      // Offline: local store still keeps progress
    }
  }

  return {
    role,
    guestEntered,
    canAccessPractice,
    teacherUser,
    studentUser,
    studentAssignments,
    studentLogs,
    activeAssignmentId,
    refreshAuth,
    ensureAuthLoaded,
    loadStudentData,
    logout,
    logStudentProgress,
  }
}
