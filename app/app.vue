<script setup lang="ts">
import { onMounted } from 'vue'
import { useHifzStore } from '~/composables/useHifzStore'
import { useAuth } from '~/composables/useAuth'
import { useI18n, type LocaleCode } from '~/composables/useI18n'

const { profile, updateProfile } = useHifzStore()
const { role, canAccessPractice, teacherUser, studentUser, ensureAuthLoaded, logout } = useAuth()
const { locale, locales, setLocale, t } = useI18n()

onMounted(ensureAuthLoaded)

function toggleTheme() {
  updateProfile({ theme: profile.value.theme === 'light' ? 'dark' : 'light' })
}
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="topbar-top">
        <NuxtLink to="/" class="topbar-brand">
          <span>{{ t('brand') }}</span>
        </NuxtLink>

        <div class="topbar-actions">
          <span class="badge">
            {{ role === 'teacher' ? `${t('navTeacher')}: ${teacherUser?.name}` : role === 'student' ? studentUser?.name : t('guest') }}
          </span>
          <select
            aria-label="Language"
            class="select"
            style="padding: var(--space-2xs) var(--space-xs); font-size: var(--text-xs);"
            :value="locale"
            @change="setLocale(($event.target as HTMLSelectElement).value as LocaleCode)"
          >
            <option v-for="l in locales" :key="l.code" :value="l.code">{{ l.label }}</option>
          </select>
          <button type="button" class="btn btn-sm" @click="toggleTheme">
            {{ profile.theme === 'light' ? 'Dark' : 'Light' }}
          </button>
          <NuxtLink v-if="role === 'guest'" to="/login" class="btn btn-primary btn-sm">{{ t('signIn') }}</NuxtLink>
          <button v-else type="button" class="btn btn-sm" @click="logout">{{ t('signOut') }}</button>
        </div>
      </div>

      <nav class="topbar-nav">
        <NuxtLink to="/" class="nav-link" exact-active-class="router-link-active">{{ t('navHome') }}</NuxtLink>
        <NuxtLink v-if="canAccessPractice" to="/sabaq" class="nav-link">
          {{ profile.track === 'hifz' ? t('navSabaq') : t('navNazira') }}
        </NuxtLink>
        <NuxtLink v-if="canAccessPractice" to="/daura" class="nav-link">{{ t('navDaura') }}</NuxtLink>
        <NuxtLink to="/teacher" class="nav-link">{{ t('navTeacher') }}</NuxtLink>
      </nav>
    </header>

    <main>
      <NuxtPage />
    </main>
  </div>
</template>
