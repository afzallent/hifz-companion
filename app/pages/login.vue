<script setup lang="ts">
import { ref } from 'vue'
import { useAuth } from '~/composables/useAuth'
import { useI18n, type LocaleCode } from '~/composables/useI18n'

const route = useRoute()
const { refreshAuth, guestEntered } = useAuth()
const { locales, setLocale, t } = useI18n()

useSeoMeta({
  title: 'Sign In — Hifz & Daura Companion',
  description: 'Sign in as a Teacher (Ustad) or Student / Self-Learner, or practice in Guest Mode.',
  robots: 'noindex, nofollow',
})

const tab = ref<'student' | 'teacher'>(route.query.tab === 'student' ? 'student' : 'teacher')
const isRegister = ref(false)
const username = ref('')
const name = ref('')
const password = ref('')
const defaultLocale = ref<LocaleCode>('en')
const error = ref<string | null>(null)
const busy = ref(false)

async function submit() {
  error.value = null
  busy.value = true
  try {
    const endpoint =
      tab.value === 'teacher'
        ? isRegister.value
          ? '/api/auth/teacher/register'
          : '/api/auth/teacher/login'
        : isRegister.value
          ? '/api/auth/student/register'
          : '/api/auth/student/login'

    await $fetch(endpoint, {
      method: 'POST',
      body: {
        username: username.value,
        password: password.value,
        ...(isRegister.value ? { name: name.value || username.value } : {}),
        ...(isRegister.value && tab.value === 'teacher' ? { defaultLocale: defaultLocale.value } : {}),
      },
    })
    if (isRegister.value && tab.value === 'teacher') {
      setLocale(defaultLocale.value, false)
    }
    await refreshAuth()
    await navigateTo(tab.value === 'teacher' ? '/teacher' : '/')
  } catch (err: unknown) {
    const e = err as { data?: { statusMessage?: string }; message?: string }
    error.value = e?.data?.statusMessage || e?.message || 'Authentication failed'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="stack" style="max-width: 480px; margin: 1rem auto;">
    <section class="card stack">
      <div>
        <h1 style="margin: 0;">{{ t('signInTitle') }}</h1>
        <p class="muted" style="margin: var(--space-2xs) 0 0;">
          {{ t('signInSubtitle') }}
        </p>
      </div>

      <div class="stepper">
        <button
          type="button"
          class="step-pill"
          :class="{ 'step-pill--active': tab === 'teacher' }"
          @click="tab = 'teacher'; error = null"
        >
          {{ t('tabTeacher') }}
        </button>
        <button
          type="button"
          class="step-pill"
          :class="{ 'step-pill--active': tab === 'student' }"
          @click="tab = 'student'; error = null"
        >
          {{ t('tabStudent') }}
        </button>
      </div>

      <form class="stack" @submit.prevent="submit">
        <div class="field-group">
          <label class="field-label" for="login-username">{{ t('usernameLabel') }}</label>
          <input id="login-username" v-model="username" class="input" required autocomplete="username" />
        </div>

        <div v-if="isRegister" class="field-group">
          <label class="field-label" for="login-name">{{ t('displayNameLabel') }}</label>
          <input id="login-name" v-model="name" class="input" placeholder="Ustad Ahmad" />
        </div>

        <div v-if="isRegister && tab === 'teacher'" class="field-group">
          <label class="field-label" for="login-locale">{{ t('defaultLanguage') }}</label>
          <select id="login-locale" v-model="defaultLocale" class="select">
            <option v-for="l in locales" :key="l.code" :value="l.code">{{ l.label }}</option>
          </select>
        </div>

        <div class="field-group">
          <label class="field-label" for="login-password">{{ t('passwordLabel') }}</label>
          <input id="login-password" v-model="password" type="password" class="input" required autocomplete="current-password" />
        </div>

        <p v-if="error" class="muted" style="color: var(--color-error); margin: 0;">{{ error }}</p>

        <div class="row" style="justify-content: space-between;">
          <button type="submit" class="btn btn-primary" :disabled="busy">
            {{ busy ? '...' : isRegister ? t('createAccountBtn') : t('signIn') }}
          </button>

          <button type="button" class="btn btn-sm" @click="isRegister = !isRegister; error = null">
            {{ isRegister ? t('switchToSignIn') : t('switchToRegister') }}
          </button>
        </div>
      </form>
    </section>

    <section class="card-muted row" style="justify-content: space-between;">
      <span class="muted">{{ t('guest') }}</span>
      <button type="button" class="btn btn-sm" @click="guestEntered = true; navigateTo('/')">
        {{ t('continueWithoutLogin') }}
      </button>
    </section>
  </div>
</template>
