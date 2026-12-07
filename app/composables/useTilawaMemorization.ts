import { ref, onBeforeUnmount } from 'vue'
import type { Tilawa, LoadProgress, Microphone, PreparedMicrophone } from '@tilawa/core/web'
import type {
  TilawaSession,
  EngineEvent,
  CheckerEvent,
  ErrorClass,
  PositionEvent,
  ReferenceAssetV3,
  TrackerState,
  WordRef,
} from '@tilawa/core'
import { ayahsRecited } from '@tilawa/core'
import { encodeWav } from '@tilawa/core/report'
import { useAuth } from '~/composables/useAuth'
import { createTilawaTtlStorage, TILAWA_CACHE_TTL_MS } from '~/utils/tilawaCache'
import type { CheckerIssueSummary, ModelTier, MutashabihatNote } from '~/types/hifz'

let sharedTilawaInstance: Tilawa | null = null
let sharedLoadedTier: ModelTier | null = null
let sharedLoadedAt = 0
let sharedLoadingPromise: Promise<Tilawa> | null = null
let sharedLoadingTier: ModelTier | null = null

const ERROR_LABELS: Record<ErrorClass, { label: string; tip: string; kind: 'memorization' | 'clarity' }> = {
  wrong_word: {
    label: 'Different word recited',
    tip: 'Listen to the Qari on this ayah and check the exact word.',
    kind: 'memorization',
  },
  omitted_word: {
    label: 'Missed word',
    tip: 'Slow down slightly around this word so it is not skipped.',
    kind: 'memorization',
  },
  added_word: {
    label: 'Extra word added',
    tip: 'Check for a similar-sounding verse (mutashabihat) nearby.',
    kind: 'memorization',
  },
  skipped_passage: {
    label: 'Skipped ayah / passage',
    tip: 'Review the transition between these two ayahs.',
    kind: 'memorization',
  },
  short_vowel: {
    label: 'Harakat / short vowel',
    tip: 'Pay attention to fathah, kasrah, or dammah endings.',
    kind: 'clarity',
  },
  missing_shadda: {
    label: 'Shadda emphasis',
    tip: 'Hold the doubled letter slightly longer with clear stress.',
    kind: 'clarity',
  },
  madd_natural: {
    label: 'Madd length',
    tip: 'Stretch the natural madd (2 counts) clearly without cutting it short.',
    kind: 'clarity',
  },
  consonant_h_ha: {
    label: 'Letter clarity: هـ vs ح',
    tip: 'Distinguish soft هـ from deep throat ح.',
    kind: 'clarity',
  },
  consonant_ain_hamza: {
    label: 'Letter clarity: ع vs ء',
    tip: 'Articulate ع clearly from the middle throat.',
    kind: 'clarity',
  },
  consonant_sad_sin: {
    label: 'Letter clarity: ص vs س',
    tip: 'Keep ص heavy (tafkhim) and س light.',
    kind: 'clarity',
  },
  consonant_dad_dal: {
    label: 'Letter clarity: ض vs د',
    tip: 'Give ض its full heavy lateral sound.',
    kind: 'clarity',
  },
  consonant_ta_ta: {
    label: 'Letter clarity: ط vs ت',
    tip: 'Keep ط heavy and elevated compared to ت.',
    kind: 'clarity',
  },
  consonant_qaf_kaf: {
    label: 'Letter clarity: ق vs ك',
    tip: 'Articulate ق from the back of the tongue.',
    kind: 'clarity',
  },
  consonant_dhal_zay: {
    label: 'Letter clarity: ذ vs ز',
    tip: 'Place the tongue tip gently on the upper teeth for ذ.',
    kind: 'clarity',
  },
  consonant_tha_sin: {
    label: 'Letter clarity: ث vs س',
    tip: 'Keep the tongue tip between the teeth for ث.',
    kind: 'clarity',
  },
}

export function describeErrorClass(errorClass: ErrorClass) {
  return ERROR_LABELS[errorClass] ?? {
    label: errorClass,
    tip: 'Listen to the Qari and repeat this ayah slowly.',
    kind: 'clarity' as const,
  }
}

const DEFAULT_MIN_CONFIDENCE = 0.45
const AMBIGUOUS_CONFIRM_FRAMES = 5

export interface MemorizationStartOptions {
  surah: number
  fromAyah: number
  toAyah: number
  endAyahWordCount?: number
  modelTier?: ModelTier
  confirmDelayMs?: number
  minConfidence?: number
  countSelfCorrections?: boolean
  silent?: boolean
  cueOnMistake?: boolean
  vad?: boolean
  skipCountdown?: boolean
  onRangeComplete?: () => void
}

export function useTilawaMemorization() {
  const status = ref<'idle' | 'loading' | 'countdown' | 'listening' | 'error'>('idle')
  const countdownText = ref<'3' | '2' | '1' | 'Start!' | null>(null)
  const errorMessage = ref<string | null>(null)
  const loadProgress = ref<LoadProgress | null>(null)
  const levelDb = ref(-60)
  const trackerState = ref<TrackerState>('acquiring')
  const expectedWord = ref<WordRef | null>(null)
  const currentWord = ref<WordRef | null>(null)
  const furthestWord = ref<WordRef | null>(null)
  const liveIssues = ref<CheckerIssueSummary[]>([])
  const sessionMistakes = ref<CheckerIssueSummary[]>([])
  const recitedAyahs = ref<number[]>([])
  const skippedAyahs = ref<number[]>([])
  const mutashabihatNotes = ref<MutashabihatNote[]>([])
  const recordedAudioUrl = ref<string | null>(null)

  let activeSession: TilawaSession | null = null
  let activeMic: Microphone | null = null
  let unsubscribeSession: (() => void) | null = null
  let unsubscribeAudio: (() => void) | null = null
  let autoCompleteTimer: ReturnType<typeof setTimeout> | null = null
  let rangeCompleteFired = false
  let activeRange: { surah: number; fromAyah: number; toAyah: number } | null = null
  let capturedEvents: EngineEvent[] = []
  let pcmChunks: Float32Array[] = []
  let recordedWavBytes: Uint8Array | null = null
  let cuedIssueIds = new Set<string>()
  let ambiguousStreak = { key: '', count: 0 }
  let cueAudioCtx: AudioContext | null = null

  function triggerMistakeCue() {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(120)
    }
    if (typeof window === 'undefined') return
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return
      if (!cueAudioCtx || cueAudioCtx.state === 'closed') {
        cueAudioCtx = new Ctx()
      }
      if (cueAudioCtx.state === 'suspended') {
        void cueAudioCtx.resume()
      }
      const now = cueAudioCtx.currentTime
      const osc = cueAudioCtx.createOscillator()
      const gain = cueAudioCtx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(520, now)
      gain.gain.setValueAtTime(0.08, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12)
      osc.connect(gain)
      gain.connect(cueAudioCtx.destination)
      osc.start(now)
      osc.stop(now + 0.12)
    } catch {
      // Ignore audio cue errors when browser blocks autoplay
    }
  }

  function pushMutashabihatNote(note: MutashabihatNote) {
    const exists = mutashabihatNotes.value.some(
      (n) =>
        n.atAyah === note.atAyah &&
        n.competingSurah === note.competingSurah &&
        n.competingAyah === note.competingAyah
    )
    if (!exists) {
      mutashabihatNotes.value.push(note)
    }
  }

  function toSummary(e: CheckerEvent): CheckerIssueSummary {
    return {
      id: e.id,
      surah: e.location.surah,
      ayah: e.location.ayah,
      word: e.location.word,
      errorClass: e.errorClass,
      state: e.state,
      timeMs: e.timeMs,
    }
  }

  function compareWordRef(a: WordRef, b: WordRef): number {
    if (a.surah !== b.surah) return a.surah - b.surah
    if (a.ayah !== b.ayah) return a.ayah - b.ayah
    return a.word - b.word
  }

  function revokeRecordedUrl() {
    if (recordedAudioUrl.value) {
      URL.revokeObjectURL(recordedAudioUrl.value)
      recordedAudioUrl.value = null
    }
    recordedWavBytes = null
  }

  function finalizeRecordedAudio() {
    if (pcmChunks.length === 0) return
    let totalLen = 0
    for (const c of pcmChunks) totalLen += c.length
    const pcm16 = new Int16Array(totalLen)
    let offset = 0
    for (const chunk of pcmChunks) {
      for (let i = 0; i < chunk.length; i++) {
        const s = Math.max(-1, Math.min(1, chunk[i]!))
        pcm16[offset++] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767)
      }
    }
    const wav = encodeWav(pcm16)
    recordedWavBytes = wav
    const copy = new Uint8Array(wav.byteLength)
    copy.set(wav)
    const blob = new Blob([copy.buffer], { type: 'audio/wav' })
    recordedAudioUrl.value = URL.createObjectURL(blob)
    pcmChunks = []
  }

  function downloadRecording(filename = 'recitation.wav') {
    if (!recordedAudioUrl.value) return
    const a = document.createElement('a')
    a.href = recordedAudioUrl.value
    a.download = filename
    a.click()
  }

  async function runCountdown() {
    status.value = 'countdown'
    for (const step of ['3', '2', '1', 'Start!'] as const) {
      countdownText.value = step
      await new Promise((r) => setTimeout(r, step === 'Start!' ? 450 : 650))
    }
    countdownText.value = null
  }

  async function loadLocalReference(baseURL: string): Promise<ReferenceAssetV3 | undefined> {
    try {
      const prefix = baseURL.endsWith('/') ? baseURL : `${baseURL}/`
      const res = await fetch(`${prefix}tilawa/ref-v3.json`)
      if (res.ok) {
        return (await res.json()) as ReferenceAssetV3
      }
    } catch {
      // Fall back to SDK default asset fetch
    }
    return undefined
  }

  function resolveEffectiveTier(requestedTier?: ModelTier): ModelTier {
    const { role } = useAuth()
    if (role.value === 'guest') return 'full'
    return requestedTier ?? 'full'
  }

  async function ensureTilawa(tier: ModelTier) {
    const isExpired =
      sharedLoadedAt > 0 &&
      Date.now() - sharedLoadedAt >= TILAWA_CACHE_TTL_MS &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)

    if (sharedTilawaInstance && sharedLoadedTier === tier && !isExpired) {
      return sharedTilawaInstance
    }

    if (sharedLoadingPromise && sharedLoadingTier === tier) {
      return sharedLoadingPromise
    }

    if (sharedLoadingPromise) {
      await sharedLoadingPromise.catch(() => {})
    }

    const loadTask = (async () => {
      const { createTilawa } = await import('@tilawa/core/web')

      if (sharedTilawaInstance && (sharedLoadedTier !== tier || isExpired)) {
        await sharedTilawaInstance.dispose()
        sharedTilawaInstance = null
        sharedLoadedTier = null
        sharedLoadedAt = 0
      }

      if (!sharedTilawaInstance) {
        const baseURL = useRuntimeConfig().app.baseURL || '/'
        const wasmPaths = `${baseURL.endsWith('/') ? baseURL : `${baseURL}/`}ort/`
        const localRef = await loadLocalReference(baseURL)
        sharedTilawaInstance = await createTilawa({
          tier,
          wasmPaths,
          storage: createTilawaTtlStorage(),
          ...(localRef ? { reference: localRef } : {}),
          onProgress: (p) => {
            loadProgress.value = p
          },
        })
        sharedLoadedTier = tier
        sharedLoadedAt = Date.now()
      }
      return sharedTilawaInstance
    })()

    sharedLoadingPromise = loadTask
    sharedLoadingTier = tier
    try {
      return await loadTask
    } finally {
      if (sharedLoadingPromise === loadTask) {
        sharedLoadingPromise = null
        sharedLoadingTier = null
      }
    }
  }

  function handlePositionEvent(pos: PositionEvent, opts: MemorizationStartOptions) {
    trackerState.value = pos.state
    if (pos.expected) {
      expectedWord.value = pos.expected
    }

    // Track Mutashabihat drift only on explicit relocation or sustained multi-frame ambiguity
    if (pos.relocated) {
      pushMutashabihatNote({
        atAyah: pos.relocated.from.ayah,
        competingSurah: pos.relocated.to.surah,
        competingAyah: pos.relocated.to.ayah,
        kind: 'relocated',
      })
    }

    if (pos.state === 'ambiguous' && pos.hypotheses && pos.hypotheses.length > 1) {
      const current = pos.hypotheses[0]?.word
      const competing = pos.hypotheses[1]?.word
      if (current && competing && (competing.surah !== opts.surah || Math.abs(competing.ayah - current.ayah) > 1)) {
        const key = `${current.ayah}:${competing.surah}:${competing.ayah}`
        if (ambiguousStreak.key === key) {
          ambiguousStreak.count += 1
        } else {
          ambiguousStreak = { key, count: 1 }
        }
        if (ambiguousStreak.count >= AMBIGUOUS_CONFIRM_FRAMES) {
          pushMutashabihatNote({
            atAyah: current.ayah,
            competingSurah: competing.surah,
            competingAyah: competing.ayah,
            kind: 'ambiguous',
          })
        }
      } else {
        ambiguousStreak = { key: '', count: 0 }
      }
    } else {
      ambiguousStreak = { key: '', count: 0 }
    }

    const topWord = pos.observed[0]?.word
    if (topWord && pos.state === 'locked') {
      currentWord.value = topWord
      const reasonableAdvance =
        !furthestWord.value ||
        (compareWordRef(topWord, furthestWord.value) > 0 && topWord.ayah <= furthestWord.value.ayah + 2)
      if (reasonableAdvance) {
        furthestWord.value = topWord
      }

      if (
        opts.onRangeComplete &&
        !rangeCompleteFired &&
        opts.endAyahWordCount &&
        topWord.surah === opts.surah &&
        topWord.ayah === opts.toAyah &&
        topWord.word >= opts.endAyahWordCount - 1
      ) {
        rangeCompleteFired = true
        autoCompleteTimer = setTimeout(() => {
          opts.onRangeComplete?.()
        }, 1500)
      }
    }
  }

  function resetSessionState(opts: MemorizationStartOptions) {
    errorMessage.value = null
    liveIssues.value = []
    sessionMistakes.value = []
    recitedAyahs.value = []
    skippedAyahs.value = []
    mutashabihatNotes.value = []
    expectedWord.value = null
    currentWord.value = null
    furthestWord.value = null
    capturedEvents = []
    pcmChunks = []
    cuedIssueIds.clear()
    ambiguousStreak = { key: '', count: 0 }
    revokeRecordedUrl()
    rangeCompleteFired = false
    activeRange = { surah: opts.surah, fromAyah: opts.fromAyah, toAyah: opts.toAyah }
    if (autoCompleteTimer) {
      clearTimeout(autoCompleteTimer)
      autoCompleteTimer = null
    }
    trackerState.value = 'acquiring'
  }

  function computeCoverage() {
    if (!activeRange) return
    const refs = ayahsRecited(capturedEvents).filter((r) => r.surah === activeRange!.surah)
    const set = new Set(refs.map((r) => r.ayah))
    recitedAyahs.value = Array.from(set).sort((a, b) => a - b)
    const skipped: number[] = []
    for (let a = activeRange.fromAyah; a <= activeRange.toAyah; a++) {
      if (!set.has(a)) skipped.push(a)
    }
    skippedAyahs.value = skipped
  }

  async function start(opts: MemorizationStartOptions) {
    if (status.value === 'loading' || status.value === 'countdown' || status.value === 'listening') return

    resetSessionState(opts)
    status.value = 'loading'
    const requestedTier = resolveEffectiveTier(opts.modelTier)
    let prepared: PreparedMicrophone | undefined

    try {
      const { prepareMicrophone } = await import('@tilawa/core/web')
      prepared = prepareMicrophone()

      const tilawa = await ensureTilawa(requestedTier)

      if (!opts.skipCountdown) {
        await runCountdown()
      }

      const session = tilawa.startMemorization(
        { surah: opts.surah, fromAyah: opts.fromAyah, toAyah: opts.toAyah },
        {
          confirm: { after: 'delay', ms: opts.confirmDelayMs ?? 3000 },
          minConfidence: opts.minConfidence ?? DEFAULT_MIN_CONFIDENCE,
          countSelfCorrections: opts.countSelfCorrections ?? false,
        }
      )
      activeSession = session

      unsubscribeAudio = session.onAudio((pcm16k) => {
        pcmChunks.push(new Float32Array(pcm16k))
      })

      unsubscribeSession = session.subscribe((event: EngineEvent) => {
        capturedEvents.push(event)
        if (event.type === 'position') {
          handlePositionEvent(event as PositionEvent, opts)
        } else if (event.type === 'checker') {
          const chk = event as CheckerEvent
          if (opts.cueOnMistake && chk.state === 'confirmed' && !cuedIssueIds.has(chk.id)) {
            cuedIssueIds.add(chk.id)
            triggerMistakeCue()
          }
          if (opts.silent) return
          const summary = toSummary(chk)
          const idx = liveIssues.value.findIndex((x) => x.id === summary.id)
          if (chk.state === 'resolved') {
            if (idx >= 0) liveIssues.value.splice(idx, 1)
          } else if (chk.state === 'confirmed' || chk.state === 'suspected') {
            if (idx >= 0) liveIssues.value[idx] = summary
            else liveIssues.value.push(summary)
          }
        }
      })

      activeMic = await tilawa.listen(session, {
        prepared,
        vad: opts.vad ?? false,
        onLevel: (db) => {
          levelDb.value = db
        },
      })
      prepared = undefined
      status.value = 'listening'
    } catch (err) {
      prepared?.release()
      countdownText.value = null
      errorMessage.value = err instanceof Error ? err.message : 'Could not start microphone or Tilawa model'
      status.value = 'error'
    }
  }

  async function checkWavFile(file: File, opts: MemorizationStartOptions): Promise<CheckerIssueSummary[]> {
    resetSessionState(opts)
    status.value = 'loading'
    try {
      const { decodeWav } = await import('@tilawa/core/web')
      const tilawa = await ensureTilawa(resolveEffectiveTier(opts.modelTier))
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { samples, sampleRate } = decodeWav(bytes)

      const session = tilawa.startMemorization(
        { surah: opts.surah, fromAyah: opts.fromAyah, toAyah: opts.toAyah },
        {
          confirm: { after: 'delay', ms: opts.confirmDelayMs ?? 2800 },
          minConfidence: opts.minConfidence ?? DEFAULT_MIN_CONFIDENCE,
          countSelfCorrections: opts.countSelfCorrections ?? false,
        }
      )
      const unsub = session.subscribe((event) => {
        capturedEvents.push(event)
        if (event.type === 'position') {
          handlePositionEvent(event as PositionEvent, opts)
        }
      })
      await session.pushAudio(samples, sampleRate)
      await session.end()
      unsub()

      const finalList = session.mistakes().map(toSummary)
      sessionMistakes.value = finalList
      computeCoverage()
      recordedAudioUrl.value = URL.createObjectURL(file)
      session.dispose()
      status.value = 'idle'
      return finalList
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : 'Could not analyze WAV file'
      status.value = 'error'
      return []
    }
  }

  async function stop(): Promise<CheckerIssueSummary[]> {
    if (autoCompleteTimer) {
      clearTimeout(autoCompleteTimer)
      autoCompleteTimer = null
    }
    if (activeMic) {
      try {
        await activeMic.stop()
      } catch {}
      activeMic = null
    }

    let finalList: CheckerIssueSummary[] = []
    if (activeSession) {
      try {
        await activeSession.end()
        finalList = activeSession.mistakes().map(toSummary)
        sessionMistakes.value = finalList
        computeCoverage()
        finalizeRecordedAudio()
      } catch {}
      unsubscribeSession?.()
      unsubscribeSession = null
      unsubscribeAudio?.()
      unsubscribeAudio = null
      activeSession.dispose()
      activeSession = null
    }

    levelDb.value = -60
    status.value = 'idle'
    return finalList
  }

  onBeforeUnmount(async () => {
    await stop()
    revokeRecordedUrl()
  })

  return {
    status,
    countdownText,
    errorMessage,
    loadProgress,
    levelDb,
    trackerState,
    expectedWord,
    currentWord,
    furthestWord,
    liveIssues,
    sessionMistakes,
    recitedAyahs,
    skippedAyahs,
    mutashabihatNotes,
    recordedAudioUrl,
    start,
    stop,
    checkWavFile,
    downloadRecording,
  }
}
