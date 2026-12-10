<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { SURAHS, getSurah } from '~/utils/surahs'
import { useHifzStore } from '~/composables/useHifzStore'
import { useAuth } from '~/composables/useAuth'
import { useI18n } from '~/composables/useI18n'
import { useQuranData } from '~/composables/useQuranData'
import { useQariAudio } from '~/composables/useQariAudio'
import { useTilawaMemorization, describeErrorClass } from '~/composables/useTilawaMemorization'
import type { CheckerIssueSummary, DauraSessionRecord, QuranAyah, QuranWord } from '~/types/hifz'

type DauraMode = 'interactive' | 'reveal' | 'silent'

interface HintEvent {
  ayah: number
  wordIndex: number
  wordText: string
  type: 'next_word' | 'prev_ayahs'
}

const { profile, recordDauraSession, getPreviousDauraForRange, updateProfile } = useHifzStore()
const { canAccessPractice, guestEntered, logStudentProgress } = useAuth()
const { t } = useI18n()

const config = useRuntimeConfig()
const canonicalUrl = `${String(config.public.siteUrl || 'https://hifz.thauba.com').replace(/\/$/, '')}/daura`

useSeoMeta({
  title: 'Daura Revision Companion — Hifz & Daura Companion',
  description:
    'Revise memorized Quran from memory with on-demand Luqmah hints, progressive ayah reveal, or Silent Listener mode and detailed slip reports.',
  ogTitle: 'Daura Revision Companion — Hifz & Daura Companion',
  ogDescription:
    'Revise memorized Quran from memory with on-demand Luqmah hints, progressive ayah reveal, or Silent Listener mode and detailed slip reports.',
  ogUrl: canonicalUrl,
})

useHead({
  link: [{ rel: 'canonical', href: canonicalUrl }],
})
const { getAyahRange } = useQuranData()
const audio = useQariAudio()
const tilawa = useTilawaMemorization()

const surah = ref(profile.value.currentSurah)
const fromAyah = ref(1)
const toAyah = ref(getSurah(profile.value.currentSurah).versesCount)
const dauraMode = ref<DauraMode>('interactive')
const silentCueEnabled = ref(true)

const ayahs = ref<QuranAyah[]>([])
const hintsUsed = ref(0)
const hintEvents = ref<HintEvent[]>([])
const revealedWordCount = ref(0)
const showPrevAyahs = ref(false)
const sessionStartedAt = ref(0)
const finishedReport = ref<{
  record: DauraSessionRecord
  previous: DauraSessionRecord | null
  hints: HintEvent[]
} | null>(null)

const surahMeta = computed(() => getSurah(surah.value))

async function loadRange() {
  const max = surahMeta.value.versesCount
  if (fromAyah.value < 1) fromAyah.value = 1
  if (toAyah.value > max) toAyah.value = max
  if (toAyah.value < fromAyah.value) toAyah.value = fromAyah.value
  ayahs.value = await getAyahRange(surah.value, fromAyah.value, toAyah.value)
}

onMounted(loadRange)
watch([surah, fromAyah, toAyah], loadRange)

// Reset word-by-word hint when tracker advances to a new word
watch(
  () => tilawa.currentWord.value,
  () => {
    revealedWordCount.value = 0
    showPrevAyahs.value = false
  }
)

/**
 * Compute the 0-based (ayah, wordIndex) of the NEXT word after what the reciter just matched.
 * Because @tilawa/core's PositionEvent.expected / observed[0].word points to the word JUST matched
 * (0-based), we advance +1 word (wrapping to the next ayah if at the end of an ayah).
 */
const nextWordOrigin = computed<{ ayah: number; wordIndex: number }>(() => {
  const matched = tilawa.furthestWord.value ?? tilawa.expectedWord.value
  if (!matched) {
    return { ayah: fromAyah.value, wordIndex: 0 }
  }
  const currentAyahObj = ayahs.value.find((a) => a.ayah === matched.ayah)
  if (!currentAyahObj) {
    return { ayah: matched.ayah, wordIndex: matched.word + 1 }
  }
  const nextIdx = matched.word + 1
  if (nextIdx < currentAyahObj.words.length) {
    return { ayah: matched.ayah, wordIndex: nextIdx }
  }
  // Wrap to first word of the next ayah within range
  if (matched.ayah < toAyah.value) {
    return { ayah: matched.ayah + 1, wordIndex: 0 }
  }
  return { ayah: matched.ayah, wordIndex: Math.max(0, currentAyahObj.words.length - 1) }
})

const hintWords = computed<QuranWord[]>(() => {
  if (revealedWordCount.value === 0) return []
  const origin = nextWordOrigin.value
  const ayahObj = ayahs.value.find((a) => a.ayah === origin.ayah)
  if (!ayahObj) return []
  return ayahObj.words.slice(origin.wordIndex, origin.wordIndex + revealedWordCount.value)
})

const previousAyahsContext = computed(() => {
  if (!showPrevAyahs.value) return []
  const curAyah = nextWordOrigin.value.ayah
  return ayahs.value.filter((a) => a.ayah >= Math.max(fromAyah.value, curAyah - 2) && a.ayah < curAyah)
})

function getWordText(ayahNum: number, wordIdx0Based: number): string {
  const a = ayahs.value.find((x) => x.ayah === ayahNum)
  return a?.words[wordIdx0Based]?.textUthmani ?? ''
}

function getAyahText(ayahNum: number): string {
  const a = ayahs.value.find((x) => x.ayah === ayahNum)
  return a ? a.words.map((w) => w.textUthmani).join(' ') : ''
}

function revealNextWord() {
  hintsUsed.value += 1
  const origin = nextWordOrigin.value
  const targetIdx = origin.wordIndex + revealedWordCount.value
  const wordText = getWordText(origin.ayah, targetIdx)
  if (wordText) {
    hintEvents.value.push({
      ayah: origin.ayah,
      wordIndex: targetIdx,
      wordText,
      type: 'next_word',
    })
  }
  revealedWordCount.value += 1
}

function togglePrevAyahs() {
  if (!showPrevAyahs.value) {
    hintsUsed.value += 1
    hintEvents.value.push({
      ayah: nextWordOrigin.value.ayah,
      wordIndex: 0,
      wordText: '',
      type: 'prev_ayahs',
    })
  }
  showPrevAyahs.value = !showPrevAyahs.value
}

function isWordRevealedInProgressiveMode(ayahNum: number, wordPos1Based: number): boolean {
  const cur = tilawa.furthestWord.value
  if (!cur) return false
  if (ayahNum < cur.ayah) return true
  // Reveal strictly before the currently tracked word so only completed words appear
  if (ayahNum === cur.ayah && wordPos1Based - 1 < cur.word) return true
  return false
}

function onKeyPointerMove(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  const r = el.getBoundingClientRect()
  const px = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2
  const py = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2
  el.style.setProperty('--px', px.toFixed(2))
  el.style.setProperty('--py', py.toFixed(2))
}

function onKeyPointerLeave(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  el.style.setProperty('--px', '0')
  el.style.setProperty('--py', '0')
  el.dataset.pressed = 'false'
}

function onKeyPointerDown(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  el.dataset.pressed = 'true'
}

function onKeyPointerUp(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  el.dataset.pressed = 'false'
}

async function startDaura() {
  finishedReport.value = null
  hintsUsed.value = 0
  hintEvents.value = []
  revealedWordCount.value = 0
  showPrevAyahs.value = false
  sessionStartedAt.value = Date.now()

  await tilawa.start({
    surah: surah.value,
    fromAyah: fromAyah.value,
    toAyah: toAyah.value,
    endAyahWordCount: ayahs.value.at(-1)?.words.length,
    modelTier: profile.value.modelTier,
    confirmDelayMs: dauraMode.value === 'silent' ? 3500 : 2800,
    countSelfCorrections: true,
    vad: profile.value.pauseFriendlyVad,
    silent: dauraMode.value === 'silent',
    cueOnMistake: dauraMode.value === 'silent' && silentCueEnabled.value,
    onRangeComplete: stopDaura,
  })
}

async function onDauraWavUpload(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  finishedReport.value = null
  hintsUsed.value = 0
  hintEvents.value = []
  const mistakes = await tilawa.checkWavFile(file, {
    surah: surah.value,
    fromAyah: fromAyah.value,
    toAyah: toAyah.value,
    modelTier: profile.value.modelTier,
    confirmDelayMs: dauraMode.value === 'silent' ? 3500 : 2800,
    countSelfCorrections: true,
  })
  const record = recordDauraSession({
    surah: surah.value,
    fromAyah: fromAyah.value,
    toAyah: toAyah.value,
    mode: dauraMode.value === 'silent' ? 'silent' : 'interactive',
    hintsUsed: 0,
    mistakes,
    recitedCount: tilawa.recitedAyahs.value.length,
    skippedAyahs: [...tilawa.skippedAyahs.value],
    mutashabihat: [...tilawa.mutashabihatNotes.value],
    durationMs: 0,
  })
  const previous = getPreviousDauraForRange(surah.value, fromAyah.value, toAyah.value)
  finishedReport.value = { record, previous, hints: [] }
}

async function stopDaura() {
  if (tilawa.status.value === 'idle') return
  const mistakes = await tilawa.stop()
  const durationMs = Math.max(0, Date.now() - sessionStartedAt.value)
  const record = recordDauraSession({
    surah: surah.value,
    fromAyah: fromAyah.value,
    toAyah: toAyah.value,
    mode: dauraMode.value === 'silent' ? 'silent' : 'interactive',
    hintsUsed: hintsUsed.value,
    mistakes,
    recitedCount: tilawa.recitedAyahs.value.length,
    skippedAyahs: [...tilawa.skippedAyahs.value],
    mutashabihat: [...tilawa.mutashabihatNotes.value],
    durationMs,
  })
  const previous = getPreviousDauraForRange(surah.value, fromAyah.value, toAyah.value)
  finishedReport.value = { record, previous, hints: [...hintEvents.value] }
  await logStudentProgress({
    mode: 'daura',
    surah: surah.value,
    fromAyah: fromAyah.value,
    toAyah: toAyah.value,
    recitedCount: tilawa.recitedAyahs.value.length,
    mistakesCount: mistakes.length,
    hintsUsed: hintsUsed.value,
    durationMs,
    passed: mistakes.length === 0 && tilawa.skippedAyahs.value.length === 0,
  })
}

const coachingSuggestions = computed(() => {
  if (!finishedReport.value) return []
  const mistakes = finishedReport.value.record.mistakes
  const hints = finishedReport.value.hints
  if (mistakes.length === 0 && hints.length === 0) {
    return ['Clean recitation with zero confirmed slips or hints. Ready for your next Juz or Surah.']
  }
  const tips: string[] = []
  if (hints.length > 0) {
    tips.push(`You requested ${hints.length} Luqmah hint(s). Review those transitions so they flow without pausing.`)
  }
  const counts = new Map<string, number>()
  for (const m of mistakes) {
    counts.set(m.errorClass, (counts.get(m.errorClass) ?? 0) + 1)
  }
  for (const [cls, count] of counts.entries()) {
    const info = describeErrorClass(cls as CheckerIssueSummary['errorClass'])
    tips.push(`${info.label} (${count}×): ${info.tip}`)
  }
  return tips
})

function openWeakAyahInSabaq(ayahNum: number) {
  updateProfile({ currentSurah: surah.value, currentAyah: ayahNum })
  navigateTo('/sabaq')
}
</script>

<template>
  <div v-if="!canAccessPractice" class="card stack" style="max-width: 520px; margin: 1.5rem auto;">
    <h2 style="margin: 0;">{{ t('guestTitle') }}</h2>
    <p class="muted" style="margin: 0;">{{ t('guestDesc') }}</p>
    <div class="row">
      <button type="button" class="btn btn-primary" @click="guestEntered = true">
        {{ t('guestCta') }} →
      </button>
      <NuxtLink to="/login" class="btn">{{ t('signIn') }}</NuxtLink>
    </div>
  </div>

  <div v-else class="stack calc-wrap">
    <!-- Retro Calculator Chassis -->
    <section class="calc-shell stack">
      <!-- Top Brand / Status Strip -->
      <header class="calc-header">
        <div class="calc-brand">
          <span
            class="calc-led"
            :class="{
              'calc-led--active': tilawa.status.value === 'listening',
              'calc-led--warn': tilawa.status.value === 'loading' || tilawa.status.value === 'countdown',
              'calc-led--error': tilawa.status.value === 'error',
            }"
          />
          <span class="calc-model-tag">DAURA · REV-01</span>
        </div>
        <span class="calc-solar" aria-hidden="true">
          <span /><span /><span /><span />
        </span>
      </header>

      <!-- Recessed LCD Readout -->
      <div class="calc-lcd">
        <div class="calc-lcd-top">
          <span>
            S{{ String(surah).padStart(3, '0') }} · {{ surahMeta.nameEnglish.toUpperCase() }}
          </span>
          <span>
            A{{ String(fromAyah).padStart(2, '0') }}–{{ String(toAyah).padStart(2, '0') }}
          </span>
        </div>

        <div v-if="tilawa.status.value === 'countdown'" class="calc-lcd-main calc-lcd-main--center">
          <span class="calc-lcd-sub">GET READY</span>
          <strong class="calc-lcd-big">{{ tilawa.countdownText.value }}</strong>
        </div>

        <div v-else-if="tilawa.status.value === 'listening'" class="calc-lcd-main">
          <div class="row" style="justify-content: space-between; width: 100%;">
            <span class="calc-lcd-chip">
              {{
                dauraMode === 'silent'
                  ? 'SILENT LISTENER'
                  : dauraMode === 'reveal'
                    ? 'REVEAL'
                    : 'INTERACTIVE'
              }}
            </span>
            <span class="calc-lcd-chip">
              {{
                tilawa.trackerState.value === 'locked'
                  ? `LOCKED · A${String(tilawa.currentWord.value?.ayah ?? fromAyah).padStart(2, '0')}`
                  : tilawa.trackerState.value.toUpperCase()
              }}
            </span>
          </div>
          <div class="row" style="justify-content: space-between; width: 100%; margin-top: var(--space-xs);">
            <VoiceMeter :level-db="tilawa.levelDb.value" :active="true" />
            <span class="calc-lcd-sub">RECITING LIVE</span>
          </div>
        </div>

        <div v-else class="calc-lcd-main">
          <div class="row" style="justify-content: space-between; width: 100%;">
            <strong class="calc-lcd-title">{{ t('dauraTitle') }}</strong>
            <span class="calc-lcd-chip">
              {{
                dauraMode === 'silent'
                  ? 'SILENT'
                  : dauraMode === 'reveal'
                    ? 'REVEAL'
                    : 'INTERACTIVE'
              }}
            </span>
          </div>
          <p class="calc-lcd-sub" style="margin: var(--space-2xs) 0 0;">
            {{
              tilawa.status.value === 'loading'
                ? t('loadingModel')
                : finishedReport
                  ? `LAST RUN: ${finishedReport.record.mistakes.length} SLIP(S) · ${finishedReport.record.recitedCount ?? 0} AYAHS`
                  : t('dauraSubtitle')
            }}
          </p>
        </div>
      </div>

      <!-- Idle / Setup Keypad -->
      <template v-if="tilawa.status.value === 'idle' || tilawa.status.value === 'error' || tilawa.status.value === 'loading'">
        <div class="calc-inputs">
          <div class="field-group" style="flex: 1; min-width: 180px;">
            <label class="field-label" for="daura-surah">{{ t('startingSurah') }}</label>
            <select
              id="daura-surah"
              v-model.number="surah"
              class="select calc-field"
              @change="fromAyah = 1; toAyah = getSurah(surah).versesCount"
            >
              <option v-for="s in SURAHS" :key="s.num" :value="s.num">
                {{ s.num }}. {{ s.nameEnglish }} ({{ s.nameArabic }})
              </option>
            </select>
          </div>

          <div class="field-group">
            <label class="field-label" for="daura-from">{{ t('fromAyah') }}</label>
            <input id="daura-from" v-model.number="fromAyah" type="number" min="1" :max="surahMeta.versesCount" class="input calc-field calc-num" />
          </div>

          <div class="field-group">
            <label class="field-label" for="daura-to">{{ t('toAyah') }}</label>
            <input id="daura-to" v-model.number="toAyah" type="number" min="fromAyah" :max="surahMeta.versesCount" class="input calc-field calc-num" />
          </div>
        </div>

        <!-- Mode Function Keys -->
        <div class="calc-mode-grid">
          <button
            type="button"
            class="calc-key"
            :class="{ 'calc-key--active': dauraMode === 'interactive' }"
            @pointermove="onKeyPointerMove"
            @pointerleave="onKeyPointerLeave"
            @pointerdown="onKeyPointerDown"
            @pointerup="onKeyPointerUp"
            @click="dauraMode = 'interactive'"
          >
            <span class="calc-key-code">F1 · INT</span>
            <span class="calc-key-label">{{ t('dauraInteractive') }}</span>
          </button>

          <button
            type="button"
            class="calc-key"
            :class="{ 'calc-key--active': dauraMode === 'reveal' }"
            @pointermove="onKeyPointerMove"
            @pointerleave="onKeyPointerLeave"
            @pointerdown="onKeyPointerDown"
            @pointerup="onKeyPointerUp"
            @click="dauraMode = 'reveal'"
          >
            <span class="calc-key-code">F2 · REV</span>
            <span class="calc-key-label">{{ t('dauraReveal') }}</span>
          </button>

          <button
            type="button"
            class="calc-key"
            :class="{ 'calc-key--active': dauraMode === 'silent' }"
            @pointermove="onKeyPointerMove"
            @pointerleave="onKeyPointerLeave"
            @pointerdown="onKeyPointerDown"
            @pointerup="onKeyPointerUp"
            @click="dauraMode = 'silent'"
          >
            <span class="calc-key-code">F3 · SIL</span>
            <span class="calc-key-label">{{ t('dauraSilent') }}</span>
          </button>
        </div>

        <label v-if="dauraMode === 'silent'" class="calc-cue-bar">
          <input v-model="silentCueEnabled" type="checkbox" />
          <span class="muted">Play soft beep &amp; vibrate when a slip is detected</span>
        </label>

        <!-- Primary Action Keys -->
        <div class="calc-action-grid">
          <button
            type="button"
            class="btn btn-primary calc-key-action"
            :disabled="tilawa.status.value === 'loading'"
            @pointermove="onKeyPointerMove"
            @pointerleave="onKeyPointerLeave"
            @pointerdown="onKeyPointerDown"
            @pointerup="onKeyPointerUp"
            @click="startDaura"
          >
            {{ tilawa.status.value === 'loading' ? t('loadingModel') : t('startDauraBtn') }}
          </button>

          <label
            class="btn btn-accent calc-key-action"
            style="cursor: pointer;"
            @pointermove="onKeyPointerMove"
            @pointerleave="onKeyPointerLeave"
            @pointerdown="onKeyPointerDown"
            @pointerup="onKeyPointerUp"
          >
            {{ t('checkWavFile') }}
            <input type="file" accept=".wav,audio/wav" style="display: none;" @change="onDauraWavUpload" />
          </label>
        </div>

        <p v-if="tilawa.errorMessage.value" class="muted" style="color: var(--color-error); margin: 0;">
          {{ tilawa.errorMessage.value }}
        </p>
      </template>

      <!-- Active Listening Keypad -->
      <template v-else-if="tilawa.status.value === 'listening'">
        <div v-if="dauraMode === 'reveal'" class="card-muted arabic-text" style="text-align: right;">
          <template v-for="a in ayahs" :key="a.ayah">
            <span>
              <template v-for="w in a.words" :key="w.position">
                <span
                  class="arabic-word"
                  :class="{
                    'arabic-word--hidden': !isWordRevealedInProgressiveMode(a.ayah, w.position),
                  }"
                >
                  {{ w.textUthmani }}
                </span>
                {{ ' ' }}
              </template>
              <span class="ayah-num">{{ a.ayah }}</span>
            </span>
          </template>
        </div>

        <p v-else class="muted" style="margin: var(--space-xs) 0; text-align: center;">
          Mushaf is hidden. Recite calmly—the session will finish automatically at Ayah {{ toAyah }}.
        </p>

        <div v-if="dauraMode !== 'silent'" class="stack" style="align-items: center;">
          <div class="calc-action-grid" style="width: 100%;">
            <button
              type="button"
              class="btn btn-primary calc-key-action"
              @pointermove="onKeyPointerMove"
              @pointerleave="onKeyPointerLeave"
              @pointerdown="onKeyPointerDown"
              @pointerup="onKeyPointerUp"
              @click="revealNextWord"
            >
              {{ revealedWordCount === 0 ? t('hintNextWord') : '+1 Word' }}
            </button>
            <button
              type="button"
              class="btn calc-key-action"
              @pointermove="onKeyPointerMove"
              @pointerleave="onKeyPointerLeave"
              @pointerdown="onKeyPointerDown"
              @pointerup="onKeyPointerUp"
              @click="togglePrevAyahs"
            >
              {{ showPrevAyahs ? 'Hide Previous Ayahs' : t('hintPrevAyahs') }}
            </button>
          </div>

          <div v-if="previousAyahsContext.length > 0" class="card-muted arabic-text" style="width: 100%; font-size: 1.4rem;">
            <div v-for="pa in previousAyahsContext" :key="pa.ayah">
              {{ pa.textUthmani }} <span class="ayah-num">{{ pa.ayah }}</span>
            </div>
          </div>

          <div v-if="hintWords.length > 0" class="card-muted arabic-text" style="width: 100%; text-align: center;">
            <span v-for="w in hintWords" :key="w.position" class="arabic-word arabic-word--active">
              {{ w.textUthmani }}
            </span>
          </div>
        </div>

        <button
          type="button"
          class="btn calc-key-stop"
          @pointermove="onKeyPointerMove"
          @pointerleave="onKeyPointerLeave"
          @pointerdown="onKeyPointerDown"
          @pointerup="onKeyPointerUp"
          @click="stopDaura"
        >
          {{ t('stopAndReport') }}
        </button>
      </template>
    </section>

    <!-- Post-Session Daura Report -->
    <section v-if="finishedReport" class="card stack">
      <div class="row" style="justify-content: space-between;">
        <div>
          <h2 style="margin: 0;">Daura Session Report</h2>
          <p class="muted" style="margin: var(--space-2xs) 0 0;">
            {{ surahMeta.nameEnglish }} ({{ finishedReport.record.fromAyah }}–{{ finishedReport.record.toAyah }}) ·
            {{ finishedReport.record.recitedCount ?? 0 }} / {{ finishedReport.record.toAyah - finishedReport.record.fromAyah + 1 }} ayahs recited ·
            {{ Math.round(finishedReport.record.durationMs / 1000) }}s ·
            {{ finishedReport.record.hintsUsed }} hint(s)
          </p>
        </div>
        <span
          class="badge"
          :class="finishedReport.record.mistakes.length === 0 ? 'badge-ok' : 'badge-warn'"
        >
          {{ finishedReport.record.mistakes.length }} slip(s)
        </span>
      </div>

      <div v-if="tilawa.recordedAudioUrl.value" class="card-muted row" style="justify-content: space-between;">
        <audio :src="tilawa.recordedAudioUrl.value" controls style="height: 36px; max-width: 100%;" />
        <button
          type="button"
          class="btn btn-sm"
          @click="tilawa.downloadRecording(`daura-s${surah}-${finishedReport.record.fromAyah}-${finishedReport.record.toAyah}.wav`)"
        >
          Download Recording (.wav)
        </button>
      </div>

      <div v-if="finishedReport.record.skippedAyahs && finishedReport.record.skippedAyahs.length > 0" class="stack">
        <h3 style="margin: 0;">Skipped Ayahs ({{ finishedReport.record.skippedAyahs.length }})</h3>
        <div
          v-for="skippedAyah in finishedReport.record.skippedAyahs"
          :key="skippedAyah"
          class="card-muted stack"
          style="gap: var(--space-xs);"
        >
          <div class="row" style="justify-content: space-between;">
            <strong>Ayah {{ skippedAyah }}</strong>
            <div class="row">
              <button
                type="button"
                class="btn btn-sm"
                @click="audio.playSingleAyah(profile.preferredReciterId, surah, skippedAyah, profile.playbackRate)"
              >
                Listen Qari
              </button>
              <button type="button" class="btn btn-sm" @click="openWeakAyahInSabaq(skippedAyah)">
                Drill in Sabaq
              </button>
            </div>
          </div>
          <p v-if="getAyahText(skippedAyah)" class="arabic-text" style="margin: 0; font-size: 1.4rem;">
            {{ getAyahText(skippedAyah) }}
          </p>
        </div>
      </div>

      <div v-if="finishedReport.record.mutashabihat && finishedReport.record.mutashabihat.length > 0" class="card-muted stack">
        <strong>Possible Mutashabihat (Similar-Verse Drift):</strong>
        <div v-for="(mn, idx) in finishedReport.record.mutashabihat" :key="idx" class="muted">
          At Ayah {{ mn.atAyah }} → drifted near {{ getSurah(mn.competingSurah).nameEnglish }} Ayah {{ mn.competingAyah }}
        </div>
      </div>

      <div v-if="finishedReport.previous" class="card-muted">
        <strong>Progress vs. Previous Session:</strong>
        <span class="muted">
          Previous run had {{ finishedReport.previous.mistakes.length }} slip(s); this run had
          {{ finishedReport.record.mistakes.length }} slip(s).
        </span>
      </div>

      <div class="stack">
        <h3 style="margin: 0;">Suggestions</h3>
        <ul style="margin: 0; padding-inline-start: var(--space-lg);">
          <li v-for="(tip, i) in coachingSuggestions" :key="i" class="muted" style="margin-bottom: var(--space-xs);">
            {{ tip }}
          </li>
        </ul>
      </div>

      <div v-if="finishedReport.hints.length > 0" class="stack">
        <h3 style="margin: 0;">Places Where You Requested a Hint</h3>
        <div
          v-for="(h, idx) in finishedReport.hints"
          :key="idx"
          class="card-muted row"
          style="justify-content: space-between;"
        >
          <div>
            <strong>Ayah {{ h.ayah }}</strong>
            <span v-if="h.wordText" class="arabic-text" style="font-size: 1.2rem; margin: 0 0.5rem;">
              {{ h.wordText }}
            </span>
            <span class="muted">({{ h.type === 'next_word' ? 'Next Word' : 'Previous Ayahs' }})</span>
          </div>
          <button
            type="button"
            class="btn btn-sm"
            @click="audio.playSingleAyah(profile.preferredReciterId, surah, h.ayah, profile.playbackRate)"
          >
            Listen Qari
          </button>
        </div>
      </div>

      <div v-if="finishedReport.record.mistakes.length > 0" class="stack">
        <h3 style="margin: 0;">Flagged Ayahs</h3>
        <div
          v-for="m in finishedReport.record.mistakes"
          :key="m.id"
          class="card-muted row"
          style="justify-content: space-between;"
        >
          <div>
            <strong>Ayah {{ m.ayah }} · Word {{ m.word + 1 }}</strong>
            <span v-if="getWordText(m.ayah, m.word)" class="arabic-text" style="font-size: 1.2rem; margin: 0 0.5rem;">
              {{ getWordText(m.ayah, m.word) }}
            </span>
            <span class="muted">{{ describeErrorClass(m.errorClass).label }}</span>
          </div>
          <div class="row">
            <button
              type="button"
              class="btn btn-sm"
              @click="audio.playSingleAyah(profile.preferredReciterId, surah, m.ayah, profile.playbackRate)"
            >
              Listen Qari
            </button>
            <button type="button" class="btn btn-sm" @click="openWeakAyahInSabaq(m.ayah)">
              Drill in Sabaq
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.calc-wrap {
  max-width: 680px;
  margin: 0 auto;
}

.calc-shell {
  background: var(--grain), var(--fibre), var(--color-card);
  border: var(--rule-hair) solid var(--color-rule);
  border-radius: var(--radius-card);
  padding: var(--space-lg);
  box-shadow:
    inset 0 1px 0 var(--color-fringe),
    0 8px 0 0 var(--color-edge),
    var(--shadow-card);
}

.calc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-sm);
}

.calc-brand {
  display: inline-flex;
  align-items: center;
  gap: var(--space-xs);
}

.calc-led {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-pill);
  background: var(--color-muted);
  border: var(--rule-hair) solid var(--color-ink);
}

.calc-led--active {
  background: var(--color-mint);
}

.calc-led--warn {
  background: var(--color-accent);
}

.calc-led--error {
  background: var(--color-accent-3);
}

.calc-model-tag {
  font-family: var(--font-outlier);
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--color-ink-2);
}

.calc-solar {
  display: inline-grid;
  grid-template-columns: repeat(4, 14px);
  gap: 2px;
  padding: 3px;
  border-radius: 6px;
  background: var(--color-paper-3);
  border: var(--rule-hair) solid var(--color-rule);
}

.calc-solar span {
  height: 12px;
  border-radius: 2px;
  background: var(--color-ink-2);
  opacity: 0.72;
}

.calc-lcd {
  background: var(--grain), var(--color-hill-1);
  border: var(--rule-hair) solid var(--color-mint-deep);
  border-radius: var(--radius-stock);
  padding: var(--space-md);
  box-shadow: inset 0 2px 6px color-mix(in oklab, var(--color-ink) 12%, transparent);
  font-family: var(--font-outlier);
  color: var(--color-ink);
}

.calc-lcd-top {
  display: flex;
  justify-content: space-between;
  gap: var(--space-sm);
  font-size: var(--text-xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--color-ink-2);
  padding-bottom: var(--space-xs);
  border-bottom: var(--rule-hair) dashed color-mix(in oklab, var(--color-ink) 22%, transparent);
}

.calc-lcd-main {
  padding-top: var(--space-sm);
}

.calc-lcd-main--center {
  text-align: center;
  padding: var(--space-md) 0;
}

.calc-lcd-title {
  font-family: var(--font-display);
  font-size: var(--text-md);
  font-weight: 600;
}

.calc-lcd-big {
  display: block;
  font-size: 2.75rem;
  font-weight: 600;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  margin-top: var(--space-xs);
}

.calc-lcd-sub {
  font-size: var(--text-xs);
  color: var(--color-ink-2);
  font-variant-numeric: tabular-nums;
}

.calc-lcd-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px var(--space-xs);
  border-radius: 6px;
  border: var(--rule-hair) solid color-mix(in oklab, var(--color-ink) 28%, transparent);
  background: color-mix(in oklab, var(--color-paper) 55%, transparent);
  font-size: 0.75rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.calc-inputs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-sm);
  align-items: flex-end;
}

.calc-field {
  background: var(--color-paper);
  border-color: var(--color-rule);
}

.calc-num {
  width: 5.5rem;
  font-family: var(--font-outlier);
  font-variant-numeric: tabular-nums;
}

.calc-mode-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: var(--space-sm);
}

/* Hairline-inspired pointer-reactive press & tilt calculator keys */
.calc-key {
  --px: 0;
  --py: 0;
  --edge: 5px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2xs);
  padding: var(--space-sm) var(--space-md);
  border: 0;
  border-radius: var(--radius-input);
  background: var(--grain), var(--fibre), var(--color-paper-2);
  color: var(--color-ink);
  text-align: start;
  cursor: pointer;
  transform: perspective(600px) rotateX(calc(var(--py) * -3deg)) rotateY(calc(var(--px) * 3deg));
  box-shadow:
    inset 0 0 0 1px var(--color-rule),
    0 var(--edge) 0 0 var(--color-edge);
  transition: transform var(--dur-micro) var(--ease-snap), translate var(--dur-micro) var(--ease-snap), box-shadow var(--dur-micro) var(--ease-snap), background-color var(--dur-micro) var(--ease-snap);
}

.calc-key:hover {
  --edge: 6px;
  translate: 0 -1px;
}

.calc-key:active,
.calc-key[data-pressed="true"] {
  --edge: 1px;
  translate: 0 4px;
  transform: perspective(600px) rotateX(calc(var(--py) * -1.5deg)) rotateY(calc(var(--px) * 1.5deg)) scale(0.985);
}

.calc-key--active {
  background: var(--grain), var(--fibre), var(--color-accent);
  color: var(--color-accent-ink);
  box-shadow:
    inset 0 0 0 1px var(--color-accent-deep),
    0 var(--edge) 0 0 var(--color-accent-deep);
}

.calc-key-code {
  font-family: var(--font-outlier);
  font-size: 0.72rem;
  font-weight: 600;
  opacity: 0.75;
}

.calc-key-label {
  font-size: var(--text-xs);
  font-weight: 600;
}

.calc-cue-bar {
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  padding: var(--space-xs) var(--space-sm);
  border-radius: var(--radius-input);
  background: var(--color-paper-2);
  border: var(--rule-hair) solid var(--color-rule);
  cursor: pointer;
}

.calc-action-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: var(--space-sm);
}

.calc-key-action,
.calc-key-stop {
  --px: 0;
  --py: 0;
  transform: perspective(600px) rotateX(calc(var(--py) * -3deg)) rotateY(calc(var(--px) * 3deg));
}

.calc-key-action[data-pressed="true"],
.calc-key-stop[data-pressed="true"] {
  --edge: 1px;
  translate: 0 4px;
  transform: perspective(600px) scale(0.985);
}

.calc-key-stop {
  width: 100%;
  background: var(--grain), var(--fibre), var(--color-sugar);
}
</style>
