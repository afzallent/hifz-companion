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
  const isPreparing = ref(false)
  const prepareSeconds = ref(0)
  const currentAyah = ref<number | null>(null)
  const currentRepeat = ref(0)
  const totalRepeats = ref(5)
  const cachingProgress = ref<number | null>(null)
  const audioError = ref<string | null>(null)

  let audioEl: HTMLAudioElement | null = null
  let cancelled = false

  function stop() {
    cancelled = true
    isPreparing.value = false
    prepareSeconds.value = 0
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

  function waitForAudioReady(el: HTMLAudioElement): Promise<void> {
    if (el.readyState >= 3) return Promise.resolve()
    return new Promise((resolve) => {
      let settled = false
      const done = () => {
        if (settled) return
        settled = true
        el.removeEventListener('canplay', done)
        el.removeEventListener('canplaythrough', done)
        el.removeEventListener('error', done)
        resolve()
      }
      el.addEventListener('canplay', done, { once: true })
      el.addEventListener('canplaythrough', done, { once: true })
      el.addEventListener('error', done, { once: true })
      setTimeout(done, 4000)
    })
  }

  function waitWarmupSeconds(seconds = 3): Promise<boolean> {
    return new Promise((resolve) => {
      isPreparing.value = true
      prepareSeconds.value = seconds
      const timer = setInterval(() => {
        if (cancelled) {
          clearInterval(timer)
          isPreparing.value = false
          prepareSeconds.value = 0
          resolve(false)
          return
        }
        if (prepareSeconds.value > 1) {
          prepareSeconds.value -= 1
        } else {
          clearInterval(timer)
          isPreparing.value = false
          prepareSeconds.value = 0
          resolve(true)
        }
      }, 1000)
    })
  }

  function playSingleUrl(src: string, rate: number, warmup = false): Promise<void> {
    return new Promise(async (resolve, reject) => {
      if (cancelled) {
        resolve()
        return
      }
      const el = new Audio(src)
      el.preload = 'auto'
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
      el.load()

      if (warmup) {
        const [ok] = await Promise.all([waitWarmupSeconds(3), waitForAudioReady(el)])
        if (!ok || cancelled) {
          resolve()
          return
        }
      } else {
        await waitForAudioReady(el)
        if (cancelled) {
          resolve()
          return
        }
      }

      el.currentTime = 0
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
      let isFirst = true
      if (opts.mode === 'ayah') {
        for (let ayah = opts.fromAyah; ayah <= opts.toAyah; ayah++) {
          if (cancelled) break
          currentAyah.value = ayah
          const url = buildAyahAudioUrl(opts.reciterId, opts.surah, ayah)
          for (let r = 1; r <= opts.repeats; r++) {
            if (cancelled) break
            currentRepeat.value = r
            const src = await resolveAudioSrc(url)
            await playSingleUrl(src, opts.rate, isFirst)
            isFirst = false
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
            await playSingleUrl(src, opts.rate, isFirst)
            isFirst = false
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
    isPreparing,
    prepareSeconds,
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
