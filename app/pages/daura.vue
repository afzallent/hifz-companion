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

useSeoMeta({
  title: 'Daura Revision Companion — Hifz & Daura Companion',
  description:
    'Revise memorized Quran from memory with on-demand Luqmah hints, progressive ayah reveal, or Silent Listener mode and detailed slip reports.',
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

  <div v-else class="stack">
    <section v-if="tilawa.status.value === 'idle' || tilawa.status.value === 'error' || tilawa.status.value === 'loading'" class="card stack">
      <div>
        <h1 style="margin: 0;">{{ t('dauraTitle') }}</h1>
        <p class="muted" style="margin: var(--space-2xs) 0 0;">
          {{ t('dauraSubtitle') }}
        </p>
      </div>

      <div class="row" style="align-items: flex-end;">
        <div class="field-group" style="flex: 1; min-width: 200px;">
          <label class="field-label" for="daura-surah">{{ t('startingSurah') }}</label>
          <select
            id="daura-surah"
            v-model.number="surah"
            class="select"
            @change="fromAyah = 1; toAyah = getSurah(surah).versesCount"
          >
            <option v-for="s in SURAHS" :key="s.num" :value="s.num">
              {{ s.num }}. {{ s.nameEnglish }} ({{ s.nameArabic }})
            </option>
          </select>
        </div>

        <div class="field-group">
          <label class="field-label" for="daura-from">{{ t('fromAyah') }}</label>
          <input id="daura-from" v-model.number="fromAyah" type="number" min="1" :max="surahMeta.versesCount" class="input" style="width: 5.5rem;" />
        </div>

        <div class="field-group">
          <label class="field-label" for="daura-to">{{ t('toAyah') }}</label>
          <input id="daura-to" v-model.number="toAyah" type="number" min="fromAyah" :max="surahMeta.versesCount" class="input" style="width: 5.5rem;" />
        </div>
      </div>

      <div class="stepper">
        <button
          type="button"
          class="step-pill"
          :class="{ 'step-pill--active': dauraMode === 'interactive' }"
          @click="dauraMode = 'interactive'"
        >
          {{ t('dauraInteractive') }}
        </button>
        <button
          type="button"
          class="step-pill"
          :class="{ 'step-pill--active': dauraMode === 'reveal' }"
          @click="dauraMode = 'reveal'"
        >
          {{ t('dauraReveal') }}
        </button>
        <button
          type="button"
          class="step-pill"
          :class="{ 'step-pill--active': dauraMode === 'silent' }"
          @click="dauraMode = 'silent'"
        >
          {{ t('dauraSilent') }}
        </button>
      </div>

      <label v-if="dauraMode === 'silent'" class="row" style="cursor: pointer;">
        <input v-model="silentCueEnabled" type="checkbox" />
        <span class="muted">Play soft beep &amp; vibrate when a slip is detected</span>
      </label>

      <div class="row">
        <button
          type="button"
          class="btn btn-primary"
          :disabled="tilawa.status.value === 'loading'"
          @click="startDaura"
        >
          {{ tilawa.status.value === 'loading' ? t('loadingModel') : t('startDauraBtn') }}
        </button>

        <label class="btn" style="cursor: pointer;">
          {{ t('checkWavFile') }}
          <input type="file" accept=".wav,audio/wav" style="display: none;" @change="onDauraWavUpload" />
        </label>
      </div>
      <p v-if="tilawa.errorMessage.value" class="muted">{{ tilawa.errorMessage.value }}</p>
    </section>

    <!-- 3, 2, 1, Start Countdown -->
    <section v-if="tilawa.status.value === 'countdown'" class="card stack" style="text-align: center; padding: var(--space-2xl) var(--space-md);">
      <span class="muted">Get ready to recite {{ surahMeta.nameEnglish }} ({{ fromAyah }}–{{ toAyah }})</span>
      <div style="font-size: 3rem; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums;">
        {{ tilawa.countdownText.value }}
      </div>
    </section>

    <!-- Active Daura Session -->
    <section v-if="tilawa.status.value === 'listening'" class="card stack" style="text-align: center; padding: var(--space-lg) var(--space-md);">
      <div class="row" style="justify-content: space-between;">
        <div class="row">
          <span class="badge badge-accent">
            {{
              dauraMode === 'silent'
                ? 'Silent Listener'
                : dauraMode === 'reveal'
                  ? 'Reveal as Recited'
                  : 'Interactive Saathi'
            }}
          </span>
          <span class="badge">
            {{ tilawa.trackerState.value === 'locked' ? `Locked · Ayah ${tilawa.currentWord.value?.ayah ?? fromAyah}` : tilawa.trackerState.value }}
          </span>
        </div>

        <div class="row">
          <VoiceMeter :level-db="tilawa.levelDb.value" :active="true" />
          <span class="muted">{{ surahMeta.nameEnglish }}</span>
        </div>
      </div>

      <!-- Progressive Reveal Mode: shows words recited so far -->
      <div v-if="dauraMode === 'reveal'" class="card-muted arabic-text" style="text-align: right; margin-top: 0.75rem;">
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

      <p v-else class="muted" style="margin: 1rem 0;">
        Mushaf is hidden. Recite calmly—the session will finish automatically at Ayah {{ toAyah }}.
      </p>

      <!-- Interactive / Reveal Luqmah Controls -->
      <div v-if="dauraMode !== 'silent'" class="stack" style="align-items: center;">
        <div class="row" style="justify-content: center;">
          <button type="button" class="btn btn-primary" @click="revealNextWord">
            {{ revealedWordCount === 0 ? t('hintNextWord') : '+1 Word' }}
          </button>
          <button type="button" class="btn" @click="togglePrevAyahs">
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

      <div class="row" style="justify-content: center; margin-top: 1rem;">
        <button type="button" class="btn" @click="stopDaura">
          {{ t('stopAndReport') }}
        </button>
      </div>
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
