<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { SURAHS, getSurah } from '~/utils/surahs'
import { useHifzStore } from '~/composables/useHifzStore'
import { useAuth } from '~/composables/useAuth'
import { useI18n } from '~/composables/useI18n'
import { useQuranData } from '~/composables/useQuranData'
import { useQariAudio, RECITERS } from '~/composables/useQariAudio'
import { useTilawaMemorization, describeErrorClass } from '~/composables/useTilawaMemorization'
import type { CheckerIssueSummary, QuranAyah } from '~/types/hifz'

type Stage = 'listen' | 'practice' | 'test'

const { profile, updateProfile, recordLessonPassed } = useHifzStore()
const { canAccessPractice, guestEntered, logStudentProgress } = useAuth()
const { t } = useI18n()

const config = useRuntimeConfig()
const canonicalUrl = `${String(config.public.siteUrl || 'https://hifz.thauba.com').replace(/\/$/, '')}/sabaq`

useSeoMeta({
  title: 'Sabaq & Nazira Practice — Hifz & Daura Companion',
  description:
    'Listen to a master Qari 5x, read aloud with clarity hints, and test your Quran memorization from memory with on-device Tilawa voice tracking.',
  ogTitle: 'Sabaq & Nazira Practice — Hifz & Daura Companion',
  ogDescription:
    'Listen to a master Qari 5x, read aloud with clarity hints, and test your Quran memorization from memory with on-device Tilawa voice tracking.',
  ogUrl: canonicalUrl,
})

useHead({
  link: [{ rel: 'canonical', href: canonicalUrl }],
})
const { loading: loadingText, error: textError, getAyahRange } = useQuranData()
const audio = useQariAudio()
const tilawa = useTilawaMemorization()

const surah = ref(profile.value.currentSurah)
const fromAyah = ref(profile.value.currentAyah)
const toAyah = ref(
  Math.min(getSurah(profile.value.currentSurah).versesCount, profile.value.currentAyah + profile.value.defaultPortionSize - 1)
)
const stage = ref<Stage>('listen')
const listenMode = ref<'portion' | 'ayah'>('portion')
const repeatsTarget = ref(profile.value.defaultListenRepeats)
const revealAsRecited = ref(false)
const testCompleted = ref(false)
const testMistakes = ref<CheckerIssueSummary[]>([])
const ayahs = ref<QuranAyah[]>([])

const surahMeta = computed(() => getSurah(surah.value))
const canAccessTest = computed(() => profile.value.track === 'hifz')

async function loadPortion() {
  const maxAyah = surahMeta.value.versesCount
  if (fromAyah.value < 1) fromAyah.value = 1
  if (fromAyah.value > maxAyah) fromAyah.value = maxAyah
  if (toAyah.value < fromAyah.value) toAyah.value = fromAyah.value
  if (toAyah.value > maxAyah) toAyah.value = maxAyah
  ayahs.value = await getAyahRange(surah.value, fromAyah.value, toAyah.value)
}

function applyQuickSize(size: number) {
  toAyah.value = Math.min(surahMeta.value.versesCount, fromAyah.value + size - 1)
  loadPortion()
}

onMounted(loadPortion)
watch([surah, fromAyah, toAyah], loadPortion)

async function startListen() {
  await audio.playPortionLoop({
    reciterId: profile.value.preferredReciterId,
    surah: surah.value,
    fromAyah: fromAyah.value,
    toAyah: toAyah.value,
    repeats: repeatsTarget.value,
    mode: listenMode.value,
    rate: profile.value.playbackRate,
  })
}

async function startPractice() {
  audio.stop()
  testCompleted.value = false
  await tilawa.start({
    surah: surah.value,
    fromAyah: fromAyah.value,
    toAyah: toAyah.value,
    modelTier: profile.value.modelTier,
    confirmDelayMs: 3000,
    vad: profile.value.pauseFriendlyVad,
    silent: false,
  })
}

async function stopPractice() {
  await tilawa.stop()
}

async function startTest() {
  audio.stop()
  testCompleted.value = false
  testMistakes.value = []
  await tilawa.start({
    surah: surah.value,
    fromAyah: fromAyah.value,
    toAyah: toAyah.value,
    endAyahWordCount: ayahs.value.at(-1)?.words.length,
    modelTier: profile.value.modelTier,
    confirmDelayMs: 2800,
    countSelfCorrections: true,
    vad: profile.value.pauseFriendlyVad,
    silent: false,
    onRangeComplete: finishTest,
  })
}

async function onTestWavUpload(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  testCompleted.value = false
  testMistakes.value = await tilawa.checkWavFile(file, {
    surah: surah.value,
    fromAyah: fromAyah.value,
    toAyah: toAyah.value,
    modelTier: profile.value.modelTier,
    confirmDelayMs: 2800,
    countSelfCorrections: true,
  })
  testCompleted.value = true
}

async function finishTest() {
  const mistakes = await tilawa.stop()
  testMistakes.value = mistakes
  testCompleted.value = true
}

async function completeAndAdvance(mistakesCount = 0) {
  await logStudentProgress({
    mode: profile.value.track === 'hifz' ? 'sabaq' : 'nazira',
    surah: surah.value,
    fromAyah: fromAyah.value,
    toAyah: toAyah.value,
    recitedCount: tilawa.recitedAyahs.value.length || toAyah.value - fromAyah.value + 1,
    mistakesCount,
    hintsUsed: 0,
    durationMs: 0,
    passed: true,
  })
  recordLessonPassed(surah.value, fromAyah.value, toAyah.value, mistakesCount)
  surah.value = profile.value.currentSurah
  fromAyah.value = profile.value.currentAyah
  toAyah.value = Math.min(
    getSurah(profile.value.currentSurah).versesCount,
    profile.value.currentAyah + profile.value.defaultPortionSize - 1
  )
  stage.value = 'listen'
  testCompleted.value = false
  testMistakes.value = []
}

function isWordActive(ayahNum: number, wordPos1Based: number) {
  const w = tilawa.currentWord.value
  return w?.surah === surah.value && w?.ayah === ayahNum && w?.word === wordPos1Based - 1
}

function isWordRevealed(ayahNum: number, wordPos1Based: number) {
  if (stage.value !== 'test') return true
  if (testCompleted.value) return true
  if (!revealAsRecited.value) return false
  const cur = tilawa.furthestWord.value
  if (!cur) return false
  if (ayahNum < cur.ayah) return true
  // Reveal strictly before the currently tracked word so only completed words appear
  if (ayahNum === cur.ayah && wordPos1Based - 1 < cur.word) return true
  return false
}

function isWordFlagged(ayahNum: number, wordPos1Based: number) {
  const list = stage.value === 'test' && testCompleted.value ? testMistakes.value : tilawa.liveIssues.value
  return list.some((m) => m.ayah === ayahNum && m.word === wordPos1Based - 1)
}

function getWordText(ayahNum: number, wordIdx0Based: number): string {
  const a = ayahs.value.find((x) => x.ayah === ayahNum)
  return a?.words[wordIdx0Based]?.textUthmani ?? ''
}

const activeIssues = computed(() =>
  stage.value === 'test' && testCompleted.value ? testMistakes.value : tilawa.liveIssues.value
)

const testPassed = computed(
  () =>
    testCompleted.value &&
    testMistakes.value.filter((m) => describeErrorClass(m.errorClass).kind === 'memorization').length === 0
)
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
    <!-- Portion Selector (hidden when Focus Mode + actively listening/testing) -->
    <section
      v-if="!(profile.focusMode && (audio.isPlaying.value || tilawa.status.value === 'listening'))"
      class="card stack"
    >
      <div class="row" style="justify-content: space-between;">
        <div>
          <h1 style="margin: 0;">{{ profile.track === 'hifz' ? t('sabaqTitle') : t('naziraTitle') }}</h1>
          <p class="muted" style="margin: var(--space-2xs) 0 0;">
            {{ t('sabaqSubtitle') }}
          </p>
        </div>
        <button
          type="button"
          class="btn btn-sm"
          @click="audio.cachePortionAudio(profile.preferredReciterId, surah, fromAyah, toAyah)"
        >
          {{ audio.cachingProgress.value !== null ? `Caching ${audio.cachingProgress.value}%` : t('saveOffline') }}
        </button>
      </div>

      <div class="row" style="align-items: flex-end;">
        <div class="field-group" style="flex: 1; min-width: 200px;">
          <label class="field-label" for="sabaq-surah">{{ t('surahLabel') }}</label>
          <select id="sabaq-surah" v-model.number="surah" class="select" @change="fromAyah = 1; applyQuickSize(profile.defaultPortionSize)">
            <option v-for="s in SURAHS" :key="s.num" :value="s.num">
              {{ s.num }}. {{ s.nameEnglish }} ({{ s.nameArabic }})
            </option>
          </select>
        </div>

        <div class="field-group">
          <label class="field-label" for="sabaq-from">{{ t('fromAyah') }}</label>
          <input id="sabaq-from" v-model.number="fromAyah" type="number" min="1" :max="surahMeta.versesCount" class="input" style="width: 5rem;" />
        </div>

        <div class="field-group">
          <label class="field-label" for="sabaq-to">{{ t('toAyah') }}</label>
          <input id="sabaq-to" v-model.number="toAyah" type="number" :min="fromAyah" :max="surahMeta.versesCount" class="input" style="width: 5rem;" />
        </div>

        <div class="field-group">
          <span class="field-label">{{ t('quickSize') }}</span>
          <div class="row" style="gap: var(--space-2xs);">
            <button v-for="n in [1, 3, 5, 10]" :key="n" type="button" class="btn btn-sm" @click="applyQuickSize(n)">
              {{ n }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- Stepper -->
    <div class="stepper">
      <button
        type="button"
        class="step-pill"
        :class="{ 'step-pill--active': stage === 'listen' }"
        @click="tilawa.stop(); stage = 'listen'"
      >
        {{ t('stepListen') }} ({{ repeatsTarget }}×)
      </button>
      <button
        type="button"
        class="step-pill"
        :class="{ 'step-pill--active': stage === 'practice' }"
        @click="audio.stop(); stage = 'practice'"
      >
        {{ t('stepPractice') }}
      </button>
      <button
        v-if="canAccessTest"
        type="button"
        class="step-pill"
        :class="{ 'step-pill--active': stage === 'test' }"
        @click="audio.stop(); stage = 'test'"
      >
        {{ t('stepTest') }}
      </button>
    </div>

    <!-- Stage Controls -->
    <section class="card stack">
      <!-- Stage 1: Listen -->
      <template v-if="stage === 'listen'">
        <div class="row" style="justify-content: space-between;">
          <div class="row">
            <button
              v-if="!audio.isPlaying.value"
              type="button"
              class="btn btn-primary"
              @click="startListen"
            >
              {{ t('playLoop') }} ({{ repeatsTarget }}×)
            </button>
            <button v-else type="button" class="btn" @click="audio.stop">{{ t('stopAudio') }}</button>

            <select v-model="listenMode" class="select">
              <option value="portion">{{ t('wholePortion') }} ({{ repeatsTarget }}×)</option>
              <option value="ayah">{{ t('ayahByAyah') }} ({{ repeatsTarget }}×)</option>
            </select>

            <select
              class="select"
              :value="profile.preferredReciterId"
              @change="updateProfile({ preferredReciterId: ($event.target as HTMLSelectElement).value })"
            >
              <option v-for="r in RECITERS" :key="r.id" :value="r.id">{{ r.name }}</option>
            </select>
          </div>

          <div class="row">
            <span v-if="audio.isPreparing.value" class="badge badge-warn">
              Preparing audio, starting in {{ audio.prepareSeconds.value }}s
            </span>
            <span v-else-if="audio.isPlaying.value" class="badge badge-accent">
              Ayah {{ audio.currentAyah.value }} · Repeat {{ audio.currentRepeat.value }} / {{ audio.totalRepeats.value }}
            </span>
            <button type="button" class="btn btn-primary" @click="audio.stop(); stage = 'practice'">
              {{ t('nextPractice') }} →
            </button>
          </div>
        </div>
        <p v-if="audio.audioError.value" class="muted">{{ audio.audioError.value }}</p>
      </template>

      <!-- Stage 2: Practice -->
      <template v-else-if="stage === 'practice'">
        <div class="row" style="justify-content: space-between;">
          <div class="row">
            <button
              v-if="tilawa.status.value !== 'listening' && tilawa.status.value !== 'countdown'"
              type="button"
              class="btn btn-primary"
              :disabled="tilawa.status.value === 'loading'"
              @click="startPractice"
            >
              {{ tilawa.status.value === 'loading' ? t('loadingModel') : t('startReadingCheck') }}
            </button>
            <button v-else type="button" class="btn" @click="stopPractice">Stop</button>

            <span v-if="tilawa.countdownText.value" class="badge badge-accent" style="font-size: 0.95rem; padding: 0.35rem 0.75rem;">
              {{ tilawa.countdownText.value }}
            </span>
            <VoiceMeter v-if="tilawa.status.value === 'listening'" :level-db="tilawa.levelDb.value" :active="true" />
            <span v-if="tilawa.status.value === 'listening'" class="badge badge-ok">
              Listening ({{ tilawa.trackerState.value }})
            </span>
          </div>

          <div class="row">
            <button
              v-if="canAccessTest"
              type="button"
              class="btn btn-primary"
              @click="tilawa.stop(); stage = 'test'"
            >
              {{ t('readyToTest') }} →
            </button>
            <button
              v-else
              type="button"
              class="btn btn-primary"
              @click="tilawa.stop(); completeAndAdvance(activeIssues.length)"
            >
              {{ t('completeNazira') }} →
            </button>
          </div>
        </div>

        <p v-if="tilawa.loadProgress.value && tilawa.status.value === 'loading'" class="muted">
          Preparing on-device model: {{ Math.round(tilawa.loadProgress.value.fraction * 100) }}%
        </p>
        <p v-if="tilawa.errorMessage.value" class="muted">{{ tilawa.errorMessage.value }}</p>
      </template>

      <!-- Stage 3: Memory Test (Hifz Only) -->
      <template v-else-if="stage === 'test'">
        <div class="row" style="justify-content: space-between;">
          <div class="row">
            <button
              v-if="tilawa.status.value !== 'listening' && tilawa.status.value !== 'countdown'"
              type="button"
              class="btn btn-primary"
              :disabled="tilawa.status.value === 'loading'"
              @click="startTest"
            >
              {{ tilawa.status.value === 'loading' ? t('loadingModel') : t('startMemoryTest') }}
            </button>
            <button v-else type="button" class="btn btn-primary" @click="finishTest">
              {{ t('finishAndReport') }}
            </button>

            <label class="row" style="cursor: pointer;">
              <input v-model="revealAsRecited" type="checkbox" />
              <span class="muted">{{ t('revealAsRecited') }}</span>
            </label>

            <label class="btn btn-sm" style="cursor: pointer;">
              {{ t('checkWavFile') }}
              <input type="file" accept=".wav,audio/wav" style="display: none;" @change="onTestWavUpload" />
            </label>
          </div>

          <div class="row">
            <span v-if="tilawa.countdownText.value" class="badge badge-accent" style="font-size: 0.95rem; padding: 0.35rem 0.75rem;">
              {{ tilawa.countdownText.value }}
            </span>
            <VoiceMeter v-if="tilawa.status.value === 'listening'" :level-db="tilawa.levelDb.value" :active="true" />
            <span v-if="tilawa.status.value === 'listening'" class="badge badge-accent">
              Testing from memory...
            </span>
          </div>
        </div>

        <div v-if="testCompleted" class="card-muted stack">
          <div class="row" style="justify-content: space-between;">
            <div>
              <strong>{{ testPassed && tilawa.skippedAyahs.value.length === 0 ? 'Ready for Ustad' : 'Needs a Little More Practice' }}</strong>
              <p class="muted" style="margin: 0.2rem 0 0;">
                Recited {{ tilawa.recitedAyahs.value.length }} / {{ toAyah - fromAyah + 1 }} ayahs ·
                {{ testMistakes.length === 0 ? 'Zero slips detected.' : `${testMistakes.length} item(s) flagged below.` }}
              </p>
              <p v-if="tilawa.skippedAyahs.value.length > 0" class="muted" style="margin: 0.2rem 0 0;">
                Skipped ayah(s): {{ tilawa.skippedAyahs.value.join(', ') }}
              </p>
            </div>
            <div class="row">
              <button type="button" class="btn btn-sm" @click="stage = 'practice'">Back to Practice</button>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                @click="completeAndAdvance(testMistakes.length)"
              >
                Mark Passed &amp; Next Portion →
              </button>
            </div>
          </div>

          <div v-if="tilawa.recordedAudioUrl.value" class="row" style="justify-content: space-between;">
            <audio :src="tilawa.recordedAudioUrl.value" controls style="height: 36px; max-width: 100%;" />
            <button
              type="button"
              class="btn btn-sm"
              @click="tilawa.downloadRecording(`sabaq-s${surah}-${fromAyah}-${toAyah}.wav`)"
            >
              Download Recording (.wav)
            </button>
          </div>
        </div>
      </template>
    </section>

    <!-- Quran Text Display -->
    <section class="card stack">
      <p v-if="loadingText" class="muted">Loading Quran text...</p>
      <p v-else-if="textError" class="muted">{{ textError }}</p>

      <div v-else class="arabic-text">
        <template v-for="a in ayahs" :key="a.ayah">
          <span
            class="ayah-block"
            :style="audio.currentAyah.value === a.ayah ? 'background: var(--color-hill-1); border-radius: var(--space-xs);' : ''"
          >
            <template v-for="w in a.words" :key="w.position">
              <span
                class="arabic-word"
                :class="{
                  'arabic-word--active': isWordActive(a.ayah, w.position),
                  'arabic-word--flagged': isWordFlagged(a.ayah, w.position),
                  'arabic-word--hidden': !isWordRevealed(a.ayah, w.position),
                }"
              >
                {{ w.textUthmani }}
              </span>
              {{ ' ' }}
            </template>
            <span class="ayah-num" :title="`Play Ayah ${a.ayah}`" style="cursor: pointer;" @click="audio.playSingleAyah(profile.preferredReciterId, surah, a.ayah, profile.playbackRate)">
              {{ a.ayah }}
            </span>
          </span>
        </template>
      </div>
    </section>

    <!-- Gentle Feedback & Suggestions -->
    <section v-if="activeIssues.length > 0" class="card stack">
      <h3 style="margin: 0;">Clarity &amp; Memorization Suggestions</h3>
      <div v-for="issue in activeIssues" :key="issue.id" class="card-muted row" style="justify-content: space-between;">
        <div>
          <span class="badge" :class="describeErrorClass(issue.errorClass).kind === 'memorization' ? 'badge-warn' : ''">
            Ayah {{ issue.ayah }} · Word {{ issue.word + 1 }}
          </span>
          <span v-if="getWordText(issue.ayah, issue.word)" class="arabic-text" style="font-size: 1.35rem; margin: 0 0.5rem;">
            {{ getWordText(issue.ayah, issue.word) }}
          </span>
          <strong>{{ describeErrorClass(issue.errorClass).label }}</strong>
          <p class="muted" style="margin: 0.25rem 0 0;">{{ describeErrorClass(issue.errorClass).tip }}</p>
        </div>
        <button
          type="button"
          class="btn btn-sm"
          @click="audio.playSingleAyah(profile.preferredReciterId, surah, issue.ayah, profile.playbackRate)"
        >
          Listen Ayah {{ issue.ayah }}
        </button>
      </div>
    </section>
  </div>
</template>
