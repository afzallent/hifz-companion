<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { SURAHS, getSurah } from '~/utils/surahs'
import { useAuth, type ProgressLogRow } from '~/composables/useAuth'
import { useI18n } from '~/composables/useI18n'

interface TeacherStudentRow {
  id: number
  username: string
  name: string
  track: 'nazira' | 'hifz'
  ustad_approved_nazira: number
  open_assignments: number
  total_logs: number
  created_at: string
}

interface TeacherAssignmentRow {
  id: number
  student_id: number
  student_name: string
  student_username: string
  mode: 'nazira' | 'sabaq' | 'daura'
  surah: number
  from_ayah: number
  to_ayah: number
  repeats: number
  status: string
  notes: string | null
  created_at: string
}

const { role, teacherUser, ensureAuthLoaded } = useAuth()
const { t } = useI18n()

useSeoMeta({
  title: 'Teacher Dashboard — Hifz & Daura Companion',
  robots: 'noindex, nofollow',
})

const students = ref<TeacherStudentRow[]>([])
const assignments = ref<TeacherAssignmentRow[]>([])
const logs = ref<ProgressLogRow[]>([])
const filterStudentId = ref<number | ''>('')
const message = ref<string | null>(null)

// Add Student form
const newUsername = ref('')
const newName = ref('')
const newPassword = ref('')
const newTrack = ref<'nazira' | 'hifz'>('nazira')

// Assign Lesson form
const assignStudentId = ref<number | ''>('')
const assignMode = ref<'nazira' | 'sabaq' | 'daura'>('nazira')
const assignSurah = ref(1)
const assignFrom = ref(1)
const assignTo = ref(5)
const assignRepeats = ref(5)
const assignNotes = ref('')

// Change Password form
const currentPassword = ref('')
const newPasswordAdmin = ref('')
const passwordMessage = ref<string | null>(null)

async function loadAll() {
  if (role.value !== 'teacher') return
  const [sRes, aRes] = await Promise.all([
    $fetch<{ students: TeacherStudentRow[] }>('/api/teacher/students'),
    $fetch<{ assignments: TeacherAssignmentRow[] }>('/api/teacher/assignments'),
  ])
  students.value = sRes.students || []
  assignments.value = aRes.assignments || []
  if (!assignStudentId.value && students.value[0]) {
    assignStudentId.value = students.value[0].id
  }
  await loadLogs()
}

async function loadLogs() {
  if (role.value !== 'teacher') return
  const q = filterStudentId.value ? `?studentId=${filterStudentId.value}` : ''
  const res = await $fetch<{ logs: ProgressLogRow[] }>(`/api/teacher/logs${q}`)
  logs.value = res.logs || []
}

onMounted(async () => {
  await ensureAuthLoaded()
  if (role.value === 'teacher') {
    await loadAll()
  }
})

watch(filterStudentId, loadLogs)

async function addStudent() {
  message.value = null
  try {
    await $fetch('/api/teacher/students', {
      method: 'POST',
      body: {
        username: newUsername.value,
        name: newName.value || newUsername.value,
        password: newPassword.value,
        track: newTrack.value,
      },
    })
    newUsername.value = ''
    newName.value = ''
    newPassword.value = ''
    message.value = 'Student added.'
    await loadAll()
  } catch (err: unknown) {
    const e = err as { data?: { statusMessage?: string } }
    message.value = e?.data?.statusMessage || 'Could not add student'
  }
}

async function toggleHifzApproval(s: TeacherStudentRow) {
  const nextTrack = s.track === 'hifz' ? 'nazira' : 'hifz'
  await $fetch(`/api/teacher/students/${s.id}`, {
    method: 'PATCH',
    body: {
      track: nextTrack,
      ustadApprovedNazira: nextTrack === 'hifz',
    },
  })
  await loadAll()
}

async function createAssignment() {
  if (!assignStudentId.value) return
  message.value = null
  await $fetch('/api/teacher/assignments', {
    method: 'POST',
    body: {
      studentId: assignStudentId.value,
      mode: assignMode.value,
      surah: assignSurah.value,
      fromAyah: assignFrom.value,
      toAyah: assignTo.value,
      repeats: assignRepeats.value,
      notes: assignNotes.value,
    },
  })
  assignNotes.value = ''
  message.value = 'Lesson assigned.'
  await loadAll()
}

async function changeTeacherPassword() {
  passwordMessage.value = null
  try {
    await $fetch('/api/auth/teacher/change-password', {
      method: 'POST',
      body: {
        currentPassword: currentPassword.value,
        newPassword: newPasswordAdmin.value,
      },
    })
    currentPassword.value = ''
    newPasswordAdmin.value = ''
    passwordMessage.value = 'Password updated in database.'
  } catch (err: unknown) {
    const e = err as { data?: { statusMessage?: string } }
    passwordMessage.value = e?.data?.statusMessage || 'Could not update password'
  }
}
</script>

<template>
  <div class="stack">
    <section v-if="role !== 'teacher'" class="card stack">
      <h1 style="margin: 0;">{{ t('teacherDashTitle') }}</h1>
      <p class="muted" style="margin: 0;">
        {{ t('teacherDashPrompt') }}
      </p>
      <div class="row">
        <NuxtLink to="/login" class="btn btn-primary">{{ t('teacherSignInBtn') }}</NuxtLink>
      </div>
    </section>

    <template v-else>
      <section class="card row" style="justify-content: space-between;">
        <div>
          <h1 style="margin: 0;">{{ t('ustadDashPrefix') }} — {{ teacherUser?.name }}</h1>
          <p class="muted" style="margin: 0.2rem 0 0;">
            {{ students.length }} student(s) · {{ assignments.length }} assignment(s) · {{ logs.length }} logged session(s)
          </p>
        </div>
        <span v-if="message" class="badge badge-ok">{{ message }}</span>
      </section>

      <!-- Add Student -->
      <section class="card stack">
        <h2 style="margin: 0;">{{ t('addStudentTitle') }}</h2>
        <form class="row" style="align-items: flex-end;" @submit.prevent="addStudent">
          <div class="field-group">
            <label class="field-label" for="stu-user">Username</label>
            <input id="stu-user" v-model="newUsername" class="input" required placeholder="e.g. zayd" />
          </div>
          <div class="field-group">
            <label class="field-label" for="stu-name">Full Name</label>
            <input id="stu-name" v-model="newName" class="input" placeholder="e.g. Zayd Ahmad" />
          </div>
          <div class="field-group">
            <label class="field-label" for="stu-pass">Password</label>
            <input id="stu-pass" v-model="newPassword" type="password" class="input" required />
          </div>
          <div class="field-group">
            <label class="field-label" for="stu-track">Track</label>
            <select id="stu-track" v-model="newTrack" class="select">
              <option value="nazira">Nazira</option>
              <option value="hifz">Hifz (Approved)</option>
            </select>
          </div>
          <button type="submit" class="btn btn-primary">Add Student</button>
        </form>

        <div v-if="students.length > 0" class="stack" style="margin-top: 0.5rem;">
          <div v-for="s in students" :key="s.id" class="card-muted row" style="justify-content: space-between;">
            <div>
              <strong>{{ s.name }}</strong>
              <span class="muted" style="margin-left: 0.4rem;">(@{{ s.username }})</span>
              <span class="badge" style="margin-left: 0.5rem;">
                {{ s.track === 'hifz' ? 'Hifz Approved' : 'Nazira' }}
              </span>
              <span class="muted" style="margin-left: 0.5rem;">
                {{ s.open_assignments }} open · {{ s.total_logs }} logs
              </span>
            </div>
            <button type="button" class="btn btn-sm" @click="toggleHifzApproval(s)">
              {{ s.track === 'hifz' ? 'Set to Nazira' : 'Approve Nazira → Hifz' }}
            </button>
          </div>
        </div>
      </section>

      <!-- Assign Lesson -->
      <section v-if="students.length > 0" class="card stack">
        <h2 style="margin: 0;">{{ t('assignPortionTitle') }}</h2>
        <form class="row" style="align-items: flex-end;" @submit.prevent="createAssignment">
          <div class="field-group">
            <label class="field-label" for="asg-stu">Student</label>
            <select id="asg-stu" v-model="assignStudentId" class="select">
              <option v-for="s in students" :key="s.id" :value="s.id">{{ s.name }}</option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label" for="asg-mode">Mode</label>
            <select id="asg-mode" v-model="assignMode" class="select">
              <option value="nazira">Nazira</option>
              <option value="sabaq">Sabaq (Hifz)</option>
              <option value="daura">Daura (Revision)</option>
            </select>
          </div>
          <div class="field-group" style="flex: 1; min-width: 180px;">
            <label class="field-label" for="asg-surah">Surah</label>
            <select
              id="asg-surah"
              v-model.number="assignSurah"
              class="select"
              @change="assignFrom = 1; assignTo = Math.min(5, getSurah(assignSurah).versesCount)"
            >
              <option v-for="su in SURAHS" :key="su.num" :value="su.num">
                {{ su.num }}. {{ su.nameEnglish }}
              </option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label" for="asg-from">From</label>
            <input id="asg-from" v-model.number="assignFrom" type="number" min="1" class="input" style="width: 4.5rem;" />
          </div>
          <div class="field-group">
            <label class="field-label" for="asg-to">To</label>
            <input id="asg-to" v-model.number="assignTo" type="number" min="1" class="input" style="width: 4.5rem;" />
          </div>
          <div class="field-group">
            <label class="field-label" for="asg-rep">Repeats</label>
            <input id="asg-rep" v-model.number="assignRepeats" type="number" min="1" class="input" style="width: 4.5rem;" />
          </div>
          <button type="submit" class="btn btn-primary">Assign</button>
        </form>
      </section>

      <!-- Progress Log / Tracker -->
      <section class="card stack">
        <div class="row" style="justify-content: space-between;">
          <h2 style="margin: 0;">{{ t('studentProgressLogTitle') }}</h2>
          <select v-model="filterStudentId" class="select">
            <option value="">{{ t('allStudents') }}</option>
            <option v-for="s in students" :key="s.id" :value="s.id">{{ s.name }}</option>
          </select>
        </div>

        <p v-if="logs.length === 0" class="muted" style="margin: 0;">No practice or test logs recorded yet.</p>

        <div v-for="log in logs" :key="log.id" class="card-muted row" style="justify-content: space-between;">
          <div>
            <strong>{{ log.student_name }}</strong>
            <span class="badge" style="margin-left: 0.4rem;">{{ log.mode }}</span>
            <span style="margin-left: 0.5rem;">
              {{ getSurah(log.surah).nameEnglish }} ({{ log.from_ayah }}–{{ log.to_ayah }})
            </span>
            <p class="muted" style="margin: 0.25rem 0 0;">
              Recited {{ log.recited_count }} / {{ log.to_ayah - log.from_ayah + 1 }} ayahs ·
              {{ log.mistakes_count }} slip(s) ·
              {{ log.hints_used }} hint(s) ·
              {{ Math.round(log.duration_ms / 1000) }}s ·
              {{ log.created_at }}
            </p>
          </div>
          <span class="badge" :class="log.passed ? 'badge-ok' : 'badge-warn'">
            {{ log.passed ? 'Passed' : 'Practicing' }}
          </span>
        </div>
      </section>

      <!-- Account Password -->
      <section class="card stack">
        <div class="row" style="justify-content: space-between;">
          <h2 style="margin: 0;">Account Security</h2>
          <span v-if="passwordMessage" class="badge">{{ passwordMessage }}</span>
        </div>
        <form class="row" style="align-items: flex-end;" @submit.prevent="changeTeacherPassword">
          <div class="field-group">
            <label class="field-label" for="cur-pw">Current Password</label>
            <input id="cur-pw" v-model="currentPassword" type="password" class="input" required />
          </div>
          <div class="field-group">
            <label class="field-label" for="new-pw">New Password</label>
            <input id="new-pw" v-model="newPasswordAdmin" type="password" class="input" required minlength="4" />
          </div>
          <button type="submit" class="btn btn-primary">Update Password</button>
        </form>
      </section>
    </template>
  </div>
</template>
