import type { TilawaOptions } from '@tilawa/core'

export const TILAWA_CACHE_NAME = 'tilawa-models'
export const TILAWA_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 1 week
const CACHED_AT_HEADER = 'x-tilawa-cached-at'

type ModelStorage = NonNullable<TilawaOptions['storage']>

/**
 * Cache API storage for @tilawa/core models with a 1-week TTL.
 * Reuses locally cached models across logins/sessions and refreshes
 * stale entries once the TTL expires (when online).
 */
export function createTilawaTtlStorage(
  ttlMs: number = TILAWA_CACHE_TTL_MS,
  cacheName: string = TILAWA_CACHE_NAME
): ModelStorage {
  if (typeof caches === 'undefined') {
    const mem = new Map<string, { bytes: Uint8Array; cachedAt: number }>()
    return {
      async get(key: string) {
        const entry = mem.get(key)
        if (!entry) return null
        if (Date.now() - entry.cachedAt >= ttlMs && isOnline()) {
          mem.delete(key)
          return null
        }
        return entry.bytes
      },
      async put(key: string, bytes: Uint8Array) {
        mem.set(key, { bytes, cachedAt: Date.now() })
      },
      async delete(key: string) {
        mem.delete(key)
      },
      async keys() {
        return [...mem.keys()]
      },
    }
  }

  const url = (key: string) => `https://tilawa.models/${key}`

  return {
    async get(key: string) {
      const cache = await caches.open(cacheName)
      const res = await cache.match(url(key))
      if (!res) return null

      const cachedAtRaw = res.headers.get(CACHED_AT_HEADER)
      const cachedAt = cachedAtRaw ? Number(cachedAtRaw) : NaN
      const isExpired = !Number.isFinite(cachedAt) || Date.now() - cachedAt >= ttlMs

      if (isExpired && isOnline()) {
        await cache.delete(url(key))
        return null
      }

      return new Uint8Array(await res.arrayBuffer())
    },

    async put(key: string, bytes: Uint8Array) {
      const cache = await caches.open(cacheName)
      const copy = new Uint8Array(bytes.byteLength)
      copy.set(bytes)
      const res = new Response(copy.buffer, {
        headers: {
          'content-length': String(bytes.length),
          [CACHED_AT_HEADER]: String(Date.now()),
        },
      })
      await cache.put(url(key), res)
    },

    async delete(key: string) {
      const cache = await caches.open(cacheName)
      await cache.delete(url(key))
    },

    async keys() {
      const cache = await caches.open(cacheName)
      const reqs = await cache.keys()
      return reqs.map((r) => new URL(r.url).pathname.slice(1))
    },
  }
}

function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false
}
