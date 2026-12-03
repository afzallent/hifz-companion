import { ref } from 'vue'
import type { QuranAyah, QuranWord } from '~/types/hifz'

const CACHE_PREFIX = 'hifz:surah:v1:'
const memoryCache = new Map<number, QuranAyah[]>()

interface QfWord {
  position: number
  char_type_name: string
  text_uthmani?: string
  text_indopak?: string
}

interface QfVerse {
  verse_number: number
  verse_key: string
  text_uthmani?: string
  words?: QfWord[]
}

export function useQuranData() {
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function loadSurah(surah: number): Promise<QuranAyah[]> {
    if (memoryCache.has(surah)) {
      return memoryCache.get(surah)!
    }

    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(`${CACHE_PREFIX}${surah}`)
        if (raw) {
          const parsed = JSON.parse(raw) as QuranAyah[]
          memoryCache.set(surah, parsed)
          return parsed
        }
      } catch {
        // Ignore storage read errors and fetch fresh
      }
    }

    loading.value = true
    error.value = null
    try {
      const url = `https://api.quran.com/api/v4/verses/by_chapter/${surah}?words=true&word_fields=text_uthmani,text_indopak&fields=text_uthmani&per_page=300`
      const res = await fetch(url)
      if (!res.ok) {
        throw new Error(`Failed to fetch Surah ${surah} (${res.status})`)
      }
      const data = (await res.json()) as { verses: QfVerse[] }

      const ayahs: QuranAyah[] = (data.verses || []).map((v) => {
        const words: QuranWord[] = (v.words || [])
          .filter((w) => w.char_type_name === 'word')
          .map((w, idx) => ({
            position: idx + 1,
            textUthmani: w.text_uthmani || '',
            textIndopak: w.text_indopak,
          }))

        return {
          surah,
          ayah: v.verse_number,
          verseKey: v.verse_key,
          textUthmani: v.text_uthmani || words.map((w) => w.textUthmani).join(' '),
          words,
        }
      })

      memoryCache.set(surah, ayahs)
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(`${CACHE_PREFIX}${surah}`, JSON.stringify(ayahs))
        } catch {
          // Ignore quota errors
        }
      }
      return ayahs
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to load Quran text'
      return []
    } finally {
      loading.value = false
    }
  }

  async function getAyahRange(surah: number, fromAyah: number, toAyah: number): Promise<QuranAyah[]> {
    const all = await loadSurah(surah)
    return all.filter((a) => a.ayah >= fromAyah && a.ayah <= toAyah)
  }

  function isSurahCached(surah: number): boolean {
    if (memoryCache.has(surah)) return true
    if (typeof window === 'undefined') return false
    return localStorage.getItem(`${CACHE_PREFIX}${surah}`) !== null
  }

  return {
    loading,
    error,
    loadSurah,
    getAyahRange,
    isSurahCached,
  }
}
