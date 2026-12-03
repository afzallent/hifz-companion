import { ref, onBeforeUnmount } from 'vue'

export interface ReciterOption {
  id: string
  name: string
  style: string
}

export const RECITERS: ReciterOption[] = [
  { id: 'Husary_128kbps', name: 'Mahmoud Khalil Al-Husary', style: 'Slow & Clear (Ideal for Learning)' },
  { id: 'Minshawy_Murattal_128kbps', name: 'Muhammad Siddiq Al-Minshawi', style: 'Murattal' },
  { id: 'Alafasy_128kbps', name: 'Mishary Rashid Alafasy', style: 'Murattal' },
]

const AUDIO_CACHE_NAME = 'hifz-qari-audio-v1'

export function buildAyahAudioUrl(reciterId: string, surah: number, ayah: number): string {
  const s = String(surah).padStart(3, '0')
  const a = String(ayah).padStart(3, '0')
  return `https://everyayah.com/data/${reciterId}/${s}${a}.mp3`
}

export function useQariAudio() {
  const isPlaying = ref(false)
  const currentAyah = ref<number | null>(null)
  const currentRepeat = ref(0)
  const totalRepeats = ref(5)
  const cachingProgress = ref<number | null>(null)
  const audioError = ref<string | null>(null)

  let audioEl: HTMLAudioElement | null = null
  let cancelled = false

  function stop() {
    cancelled = true
    if (audioEl) {
      audioEl.pause()
      audioEl.src = ''
      audioEl = null
    }
    isPlaying.value = false
    currentAyah.value = null
    currentRepeat.value = 0
  }

  async function resolveAudioSrc(url: string): Promise<string> {
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(AUDIO_CACHE_NAME)
        const cached = await cache.match(url)
        if (cached) {
          const blob = await cached.blob()
          return URL.createObjectURL(blob)
        }
      } catch {
        // Fallback to network URL
      }
    }
    return url
  }

  function playSingleUrl(src: string, rate: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (cancelled) {
        resolve()
        return
      }
      const el = new Audio(src)
      el.playbackRate = rate
      audioEl = el
      el.onended = () => {
        if (src.startsWith('blob:')) URL.revokeObjectURL(src)
        resolve()
      }
      el.onerror = () => {
        if (src.startsWith('blob:')) URL.revokeObjectURL(src)
        reject(new Error('Could not play Qari audio'))
      }
      el.play().catch(reject)
    })
  }

  async function playPortionLoop(opts: {
    reciterId: string
    surah: number
    fromAyah: number
    toAyah: number
    repeats: number
    mode: 'portion' | 'ayah'
    rate: number
    onComplete?: () => void
  }) {
    stop()
    cancelled = false
    audioError.value = null
    isPlaying.value = true
    totalRepeats.value = opts.repeats

    try {
      if (opts.mode === 'ayah') {
        for (let ayah = opts.fromAyah; ayah <= opts.toAyah; ayah++) {
          if (cancelled) break
          currentAyah.value = ayah
          const url = buildAyahAudioUrl(opts.reciterId, opts.surah, ayah)
          for (let r = 1; r <= opts.repeats; r++) {
            if (cancelled) break
            currentRepeat.value = r
            const src = await resolveAudioSrc(url)
            await playSingleUrl(src, opts.rate)
          }
        }
      } else {
        for (let r = 1; r <= opts.repeats; r++) {
          if (cancelled) break
          currentRepeat.value = r
          for (let ayah = opts.fromAyah; ayah <= opts.toAyah; ayah++) {
            if (cancelled) break
            currentAyah.value = ayah
            const url = buildAyahAudioUrl(opts.reciterId, opts.surah, ayah)
            const src = await resolveAudioSrc(url)
            await playSingleUrl(src, opts.rate)
          }
        }
      }
      if (!cancelled) {
        opts.onComplete?.()
      }
    } catch (err) {
      if (!cancelled) {
        audioError.value = err instanceof Error ? err.message : 'Audio playback error'
      }
    } finally {
      if (!cancelled) {
        isPlaying.value = false
        currentAyah.value = null
      }
    }
  }

  async function playSingleAyah(reciterId: string, surah: number, ayah: number, rate = 1) {
    await playPortionLoop({
      reciterId,
      surah,
      fromAyah: ayah,
      toAyah: ayah,
      repeats: 1,
      mode: 'portion',
      rate,
    })
  }

  async function cachePortionAudio(reciterId: string, surah: number, fromAyah: number, toAyah: number) {
    if (typeof caches === 'undefined') return
    const total = Math.max(1, toAyah - fromAyah + 1)
    cachingProgress.value = 0
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME)
      for (let i = 0; i < total; i++) {
        const ayah = fromAyah + i
        const url = buildAyahAudioUrl(reciterId, surah, ayah)
        const existing = await cache.match(url)
        if (!existing) {
          const res = await fetch(url)
          if (res.ok) {
            await cache.put(url, res)
          }
        }
        cachingProgress.value = Math.round(((i + 1) / total) * 100)
      }
    } catch {
      // Offline or CORS error; ignore gracefully
    } finally {
      setTimeout(() => {
        cachingProgress.value = null
      }, 1200)
    }
  }

  onBeforeUnmount(() => {
    stop()
  })

  return {
    isPlaying,
    currentAyah,
    currentRepeat,
    totalRepeats,
    cachingProgress,
    audioError,
    playPortionLoop,
    playSingleAyah,
    cachePortionAudio,
    stop,
  }
}
