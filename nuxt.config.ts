import { fileURLToPath } from 'node:url'

const baseURL = process.env.NUXT_APP_BASE_URL || '/'
const siteUrl = process.env.NUXT_PUBLIC_SITE_URL || 'https://hifz.thauba.com'
const gaMeasurementId = process.env.NUXT_PUBLIC_GA_ID || 'G-ZE7QBKT2MP'

export default defineNuxtConfig({
  compatibilityDate: '2026-09-01',
  devtools: { enabled: false },
  telemetry: false,
  ssr: true,
  modules: ['@vite-pwa/nuxt'],
  css: [
    '@astryxdesign/core/reset.css',
    '@astryxdesign/core/astryx.css',
    '@astryxdesign/theme-neutral/theme.css',
    '~/assets/css/main.css',
  ],
  alias: {
    '~/': fileURLToPath(new URL('./app/', import.meta.url)),
  },
  runtimeConfig: {
    sessionSecret: process.env.HIFZ_SESSION_SECRET || 'hifz-companion-dev-secret-change-in-prod',
    dbPath: process.env.HIFZ_DB_PATH || '',
    public: {
      siteUrl,
    },
  },
  app: {
    baseURL,
    head: {
      htmlAttrs: {
        lang: 'en',
        dir: 'ltr',
        'data-astryx-theme': 'neutral',
        'data-theme': 'light',
      },
      title: 'Hifz & Daura Companion — Nazira, Sabaq & Quran Memorization',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'robots', content: 'index, follow' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'theme-color', content: '#065f46' },
        {
          name: 'description',
          content: 'Free offline-first Quran memorization companion for Nazira, Hifz (Sabaq), and Daura revision with on-device voice tracking, Qari audio loops, and Ustad classroom tools.',
        },
        {
          name: 'keywords',
          content: 'Hifz e Quran, Quran memorization app, Daura companion, Nazira practice, Sabaq Hifz, Tilawa voice check, offline Quran study',
        },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Hifz & Daura Companion' },
        { property: 'og:title', content: 'Hifz & Daura Companion — Nazira, Sabaq & Quran Memorization' },
        {
          property: 'og:description',
          content: 'Structured Nazira, Hifz (Sabaq), and Daura practice with on-device Tilawa voice tracking and offline Qari audio.',
        },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: 'Hifz & Daura Companion' },
        {
          name: 'twitter:description',
          content: 'Offline-first Quran memorization companion for Nazira, Sabaq, and Daura.',
        },
      ],
      link: [
        { rel: 'icon', href: `${baseURL}icon.svg`, type: 'image/svg+xml' },
        { rel: 'preconnect', href: 'https://api.fontshare.com' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://api.fontshare.com/v2/css?f[]=chillax@500,600&display=swap',
        },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Noto+Sans+Malayalam:wght@400;500;600;700&family=Scheherazade+New:wght@400;700&display=swap',
        },
      ],
      script: [
        // Google tag (gtag.js) — disabled on localhost
        {
          innerHTML: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;if(!/^(localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0|\\[::1\\])$/.test(location.hostname)&&!location.hostname.endsWith('.local')){var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id=${gaMeasurementId}';document.head.appendChild(s);gtag('js',new Date());gtag('config','${gaMeasurementId}');}`,
        },
        {
          type: 'application/ld+json',
          innerHTML: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebApplication',
            name: 'Hifz & Daura Companion',
            url: siteUrl,
            applicationCategory: 'EducationalApplication',
            operatingSystem: 'Any',
            inLanguage: ['en', 'ar', 'ur', 'bn', 'ml', 'ta'],
            description:
              'Offline-first Quran memorization companion for Nazira, Hifz (Sabaq), and Daura revision with on-device voice tracking and Ustad classroom tools.',
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'USD',
            },
          }),
        },
      ],
    },
  },
  pwa: {
    registerType: 'autoUpdate',
    manifest: {
      name: 'Hifz & Daura Companion',
      short_name: 'Hifz Companion',
      description: 'Offline-first Nazira, Sabaq & Daura practice companion.',
      theme_color: '#18181b',
      background_color: '#fafafa',
      display: 'standalone',
      start_url: baseURL,
      scope: baseURL,
    },
    workbox: {
      navigateFallback: undefined,
      globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm,mjs}'],
      maximumFileSizeToCacheInBytes: 35 * 1024 * 1024,
    },
  },
})
