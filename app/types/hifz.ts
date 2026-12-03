import type { ErrorClass } from '@tilawa/core'

export type TrackMode = 'nazira' | 'hifz'
export type PortionSize = 1 | 2 | 3 | 5 | 10
export type ModelTier = 'lite' | 'full'

export interface SurahMeta {
  num: number
  nameEnglish: string
  nameArabic: string
  versesCount: number
}

export interface QuranWord {
  position: number
  textUthmani: string
  textIndopak?: string
}

export interface QuranAyah {
  surah: number
  ayah: number
  verseKey: string
  textUthmani: string
  words: QuranWord[]
}

export interface StudentProfile {
  id: string
  name: string
  track: TrackMode
  ustadApprovedNazira: boolean
  currentSurah: number
  currentAyah: number
  defaultPortionSize: PortionSize
  defaultListenRepeats: number
  preferredReciterId: string
  playbackRate: number
  modelTier: ModelTier
  focusMode: boolean
  pauseFriendlyVad: boolean
  theme: 'light' | 'dark'
}

export interface MutashabihatNote {
  atAyah: number
  competingSurah: number
  competingAyah: number
  kind: 'ambiguous' | 'relocated'
}

export interface CheckerIssueSummary {
  id: string
  surah: number
  ayah: number
  word: number
  errorClass: ErrorClass
  state: string
  timeMs: number
}

export interface LessonRecord {
  id: string
  surah: number
  fromAyah: number
  toAyah: number
  track: TrackMode
  passedAt: string
  mistakesCount: number
}

export interface DauraSessionRecord {
  id: string
  surah: number
  fromAyah: number
  toAyah: number
  mode: 'interactive' | 'silent'
  hintsUsed: number
  mistakes: CheckerIssueSummary[]
  recitedCount?: number
  skippedAyahs?: number[]
  mutashabihat?: MutashabihatNote[]
  durationMs: number
  createdAt: string
}
