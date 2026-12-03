import { ref, computed } from 'vue'
import type {
  DauraSessionRecord,
  LessonRecord,
  PortionSize,
  StudentProfile,
  TrackMode,
} from '~/types/hifz'
import { getSurah } from '~/utils/surahs'

const PROFILE_KEY = 'hifz:profile:v1'
const LESSONS_KEY = 'hifz:lessons:v1'
const DAURA_KEY = 'hifz:daura:v1'

const DEFAULT_PROFILE: StudentProfile = {
  id: 'default',
  name: 'Student',
  track: 'nazira',
  ustadApprovedNazira: false,
  currentSurah: 1,
  currentAyah: 1,
  defaultPortionSize: 5,
  defaultListenRepeats: 5,
  preferredReciterId: 'Husary_128kbps',
  playbackRate: 1,
  modelTier: 'full',
  focusMode: false,
  pauseFriendlyVad: false,
  theme: 'light',
}

const profile = ref<StudentProfile>({ ...DEFAULT_PROFILE })
const lessons = ref<LessonRecord[]>([])
const dauraSessions = ref<DauraSessionRecord[]>([])
let initialized = false

function loadFromStorage() {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  try {
    const pRaw = localStorage.getItem(PROFILE_KEY)
    if (pRaw) profile.value = { ...DEFAULT_PROFILE, ...JSON.parse(pRaw) }
    const lRaw = localStorage.getItem(LESSONS_KEY)
    if (lRaw) lessons.value = JSON.parse(lRaw)
    const dRaw = localStorage.getItem(DAURA_KEY)
    if (dRaw) dauraSessions.value = JSON.parse(dRaw)
  } catch {
    // Ignore parse errors
  }
  applyTheme(profile.value.theme)
}

function saveProfile() {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile.value))
  } catch {
    // Ignore quota errors
  }
}

function applyTheme(theme: 'light' | 'dark') {
  if (typeof document === 'undefined') return
  document.documentElement.setAttribute('data-theme', theme)
  document.documentElement.setAttribute('data-astryx-theme', 'neutral')
}

export function useHifzStore() {
  loadFromStorage()

  const activePortion = computed(() => {
    const surahMeta = getSurah(profile.value.currentSurah)
    const fromAyah = Math.max(1, Math.min(profile.value.currentAyah, surahMeta.versesCount))
    const toAyah = Math.min(surahMeta.versesCount, fromAyah + profile.value.defaultPortionSize - 1)
    return {
      surah: surahMeta.num,
      surahName: surahMeta.nameEnglish,
      surahArabic: surahMeta.nameArabic,
      fromAyah,
      toAyah,
      totalInSurah: surahMeta.versesCount,
    }
  })

  function updateProfile(patch: Partial<StudentProfile>) {
    profile.value = { ...profile.value, ...patch }
    if (patch.theme) applyTheme(patch.theme)
    saveProfile()
  }

  function setTrack(track: TrackMode) {
    updateProfile({ track })
  }

  function setPortionSize(size: PortionSize) {
    updateProfile({ defaultPortionSize: size })
  }

  function recordLessonPassed(surah: number, fromAyah: number, toAyah: number, mistakesCount: number) {
    const entry: LessonRecord = {
      id: `${Date.now()}`,
      surah,
      fromAyah,
      toAyah,
      track: profile.value.track,
      passedAt: new Date().toISOString(),
      mistakesCount,
    }
    lessons.value = [entry, ...lessons.value].slice(0, 200)
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(LESSONS_KEY, JSON.stringify(lessons.value))
      } catch {}
    }

    // Advance cursor to next portion
    const surahMeta = getSurah(surah)
    if (toAyah < surahMeta.versesCount) {
      updateProfile({ currentSurah: surah, currentAyah: toAyah + 1 })
    } else if (surah < 114) {
      updateProfile({ currentSurah: surah + 1, currentAyah: 1 })
    }
  }

  function recordDauraSession(record: Omit<DauraSessionRecord, 'id' | 'createdAt'>): DauraSessionRecord {
    const full: DauraSessionRecord = {
      ...record,
      id: `${Date.now()}`,
      createdAt: new Date().toISOString(),
    }
    dauraSessions.value = [full, ...dauraSessions.value].slice(0, 100)
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(DAURA_KEY, JSON.stringify(dauraSessions.value))
      } catch {}
    }
    return full
  }

  function getPreviousDauraForRange(surah: number, fromAyah: number, toAyah: number): DauraSessionRecord | null {
    return (
      dauraSessions.value.find(
        (d, idx) => idx > 0 && d.surah === surah && d.fromAyah <= toAyah && d.toAyah >= fromAyah
      ) ?? null
    )
  }

  return {
    profile,
    lessons,
    dauraSessions,
    activePortion,
    updateProfile,
    setTrack,
    setPortionSize,
    recordLessonPassed,
    recordDauraSession,
    getPreviousDauraForRange,
  }
}
