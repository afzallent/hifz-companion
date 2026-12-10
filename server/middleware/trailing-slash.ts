import { sendRedirect, getRequestURL } from 'h3'

export default defineEventHandler((event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') return
  const url = getRequestURL(event)
  const pathname = url.pathname

  if (pathname.length > 1 && pathname.endsWith('/') && !pathname.startsWith('/_nuxt/') && !pathname.startsWith('/api/')) {
    const normalized = pathname.replace(/\/+$/, '')
    return sendRedirect(event, `${normalized}${url.search}`, 301)
  }
})
