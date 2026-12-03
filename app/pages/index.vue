<script setup lang="ts">
import { ref } from 'vue'
import { useHifzStore } from '~/composables/useHifzStore'
import { useAuth, type StudentAssignment } from '~/composables/useAuth'
import { useI18n } from '~/composables/useI18n'
import { RECITERS } from '~/composables/useQariAudio'
import { getSurah } from '~/utils/surahs'
import type { PortionSize } from '~/types/hifz'

const { profile, activePortion, lessons, dauraSessions, updateProfile, setPortionSize } = useHifzStore()
const { role, guestEntered, studentAssignments, studentLogs, activeAssignmentId } = useAuth()
const { t } = useI18n()

useSeoMeta({
  title: 'Hifz & Daura Companion — Nazira, Sabaq & Quran Memorization',
  description:
    'Free offline-first Quran memorization companion for Nazira, Hifz (Sabaq), and Daura revision with on-device voice tracking, Qari audio loops, and Ustad classroom tools.',
})

const portionPresets: PortionSize[] = [1, 2, 3, 5, 10]

function enterGuestMode() {
  guestEntered.value = true
}

function startAssignment(a: StudentAssignment) {
  activeAssignmentId.value = a.id
  updateProfile({
    currentSurah: a.surah,
    currentAyah: a.from_ayah,
    defaultPortionSize: Math.max(1, a.to_ayah - a.from_ayah + 1) as PortionSize,
    defaultListenRepeats: a.repeats,
    track: a.mode === 'sabaq' ? 'hifz' : 'nazira',
  })
  navigateTo(a.mode === 'daura' ? '/daura' : '/sabaq')
}
</script>

<template>
  <!-- Colorful Landing Page for New / Guest Visitors -->
  <div v-if="role === 'guest' && !guestEntered" class="stack" style="gap: 1.35rem;">
    <section class="landing-hero stack">
      <div class="row" style="justify-content: space-between;">
        <span class="landing-hero-badge">On-Device Tilawa · Offline-First</span>
        <span class="landing-hero-badge">Nazira · Sabaq · Daura</span>
      </div>
      <div>
        <h1 style="margin: 0.25rem 0 0.5rem; color: #ffffff; font-size: 1.75rem;">
          {{ t('heroTitle') }}
        </h1>
        <p style="margin: 0; color: rgba(255, 255, 255, 0.9); max-width: 640px; line-height: 1.55;">
          {{ t('heroSubtitle') }}
        </p>
      </div>
    </section>

    <section class="landing-grid">
      <article class="entry-card entry-card--emerald">
        <div class="stack" style="gap: 0.5rem;">
          <span class="entry-pill entry-pill--emerald">{{ t('guestPill') }}</span>
          <h2 style="margin: 0; font-size: 1.15rem;">{{ t('guestTitle') }}</h2>
          <p class="muted" style="margin: 0;">
            {{ t('guestDesc') }}
          </p>
        </div>
        <button type="button" class="btn btn-primary" style="background: #059669; border-color: #059669;" @click="enterGuestMode">
          {{ t('guestCta') }} →
        </button>
      </article>

      <article class="entry-card entry-card--indigo">
        <div class="stack" style="gap: 0.5rem;">
          <span class="entry-pill entry-pill--indigo">{{ t('learnerPill') }}</span>
          <h2 style="margin: 0; font-size: 1.15rem;">{{ t('learnerTitle') }}</h2>
          <p class="muted" style="margin: 0;">
            {{ t('learnerDesc') }}
          </p>
        </div>
        <NuxtLink to="/login?tab=student" class="btn btn-primary" style="background: #2563eb; border-color: #2563eb;">
          {{ t('learnerCta') }} →
        </NuxtLink>
      </article>

      <article class="entry-card entry-card--amber">
        <div class="stack" style="gap: 0.5rem;">
          <span class="entry-pill entry-pill--amber">{{ t('teacherPill') }}</span>
          <h2 style="margin: 0; font-size: 1.15rem;">{{ t('teacherTitle') }}</h2>
          <p class="muted" style="margin: 0;">
            {{ t('teacherDesc') }}
          </p>
        </div>
        <NuxtLink to="/login?tab=teacher" class="btn btn-primary" style="background: #d97706; border-color: #d97706;">
          {{ t('teacherCta') }} →
        </NuxtLink>
      </article>
    </section>

    <section class="card stack">
      <h3 style="margin: 0;">{{ t('howItWorks') }}</h3>
      <div class="landing-grid">
        <div class="card-muted stack" style="gap: 0.3rem;">
          <strong>{{ t('trackNazira') }}</strong>
          <span class="muted">{{ t('howNazira') }}</span>
        </div>
        <div class="card-muted stack" style="gap: 0.3rem;">
          <strong>{{ t('trackHifz') }}</strong>
          <span class="muted">{{ t('howHifz') }}</span>
        </div>
        <div class="card-muted stack" style="gap: 0.3rem;">
          <strong>{{ t('trackDaura') }}</strong>
          <span class="muted">{{ t('howDaura') }}</span>
        </div>
      </div>
    </section>
  </div>

  <!-- Main Practice Dashboard (Guest Entered / Signed-In User) -->
  <div v-else class="stack">
    <section v-if="role === 'student' && studentAssignments.length > 0" class="card stack">
      <h2 style="margin: 0;">{{ t('assignedByUstad') }}</h2>
      <div v-for="a in studentAssignments" :key="a.id" class="card-muted row" style="justify-content: space-between;">
        <div>
          <span class="badge">{{ a.mode }}</span>
          <strong style="margin-left: 0.45rem;">
            {{ getSurah(a.surah).nameEnglish }} ({{ a.from_ayah }}–{{ a.to_ayah }})
          </strong>
          <span class="badge" :class="a.status === 'completed' ? 'badge-ok' : ''" style="margin-left: 0.45rem;">
            {{ a.status }}
          </span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" @click="startAssignment(a)">
          Start
        </button>
      </div>
    </section>

    <section class="card stack">
      <div class="row" style="justify-content: space-between;">
        <div>
          <h1 style="margin: 0 0 0.25rem;">{{ t('heroTitle') }}</h1>
          <p class="muted" style="margin: 0;">
            {{ t('heroSubtitle') }}
          </p>
        </div>
        <button v-if="role === 'guest'" type="button" class="btn btn-sm" @click="guestEntered = false">
          ← {{ t('backToWelcome') }}
        </button>
        <span v-else class="badge badge-accent">Astryx Neutral</span>
      </div>

      <div class="stepper">
        <button
          type="button"
          class="step-pill"
          :class="{ 'step-pill--active': profile.track === 'nazira' }"
          @click="updateProfile({ track: 'nazira' })"
        >
          {{ t('trackNazira') }}
        </button>
        <button
          type="button"
          class="step-pill"
          :class="{ 'step-pill--active': profile.track === 'hifz' }"
          @click="updateProfile({ track: 'hifz' })"
        >
          {{ t('trackHifz') }}
        </button>
        <NuxtLink to="/daura" class="step-pill" style="text-decoration: none; text-align: center;">
          {{ t('trackDaura') }}
        </NuxtLink>
      </div>

      <div v-if="profile.track === 'hifz'" class="card-muted row" style="justify-content: space-between;">
        <div>
          <strong>{{ t('ustadApprovalTitle') }}</strong>
          <p class="muted" style="margin: 0.2rem 0 0;">
            {{ t('ustadApprovalDesc') }}
          </p>
        </div>
        <label class="row" style="cursor: pointer;">
          <input
            type="checkbox"
            :checked="profile.ustadApprovedNazira"
            @change="updateProfile({ ustadApprovedNazira: ($event.target as HTMLInputElement).checked })"
          />
          <span>{{ t('approvedSelfPaced') }}</span>
        </label>
      </div>
    </section>

    <section class="card stack">
      <div class="row" style="justify-content: space-between;">
        <div>
          <span class="field-label">{{ t('currentPortion') }}</span>
          <h2 style="margin: 0.2rem 0 0;">
            {{ activePortion.surah }}. {{ activePortion.surahName }} ({{ activePortion.surahArabic }})
          </h2>
          <p class="muted" style="margin: 0.2rem 0 0;">
            Ayah {{ activePortion.fromAyah }} – {{ activePortion.toAyah }} / {{ activePortion.totalInSurah }}
          </p>
        </div>
        <div class="row">
          <NuxtLink to="/sabaq" class="btn btn-primary">
            {{ profile.track === 'hifz' ? t('startSabaq') : t('startNazira') }}
          </NuxtLink>
          <NuxtLink to="/daura" class="btn">{{ t('startDaura') }}</NuxtLink>
        </div>
      </div>
    </section>

    <section v-if="role === 'student' && studentAssignments.length > 0" class="card stack">
      <h2 style="margin: 0;">{{ t('assignedByUstad') }}</h2>
      <div v-for="a in studentAssignments" :key="a.id" class="card-muted row" style="justify-content: space-between;">
        <div>
          <span class="badge">{{ a.mode }}</span>
          <strong style="margin-left: 0.45rem;">
            {{ getSurah(a.surah).nameEnglish }} ({{ a.from_ayah }}–{{ a.to_ayah }})
          </strong>
          <span class="badge" :class="a.status === 'completed' ? 'badge-ok' : ''" style="margin-left: 0.45rem;">
            {{ a.status }}
          </span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" @click="startAssignment(a)">
          Start
        </button>
      </div>
    </section>

    <section class="card stack">
      <h3 style="margin: 0;">{{ t('capacityPrefs') }}</h3>

      <div class="row" style="gap: 1.25rem; align-items: flex-end;">
        <div class="field-group">
          <span class="field-label">{{ t('portionSizeAyahs') }}</span>
          <div class="row" style="gap: 0.35rem;">
            <button
              v-for="size in portionPresets"
              :key="size"
              type="button"
              class="btn btn-sm"
              :class="{ 'btn-primary': profile.defaultPortionSize === size }"
              @click="setPortionSize(size)"
            >
              {{ size }}
            </button>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label" for="repeats-input">{{ t('listenRepeats') }}</label>
          <input
            id="repeats-input"
            type="number"
            min="1"
            max="20"
            class="input"
            style="width: 5.5rem;"
            :value="profile.defaultListenRepeats"
            @change="updateProfile({ defaultListenRepeats: Math.max(1, Number(($event.target as HTMLInputElement).value) || 5) })"
          />
        </div>

        <div class="field-group" style="flex: 1; min-width: 200px;">
          <label class="field-label" for="reciter-select">{{ t('qariLabel') }}</label>
          <select
            id="reciter-select"
            class="select"
            :value="profile.preferredReciterId"
            @change="updateProfile({ preferredReciterId: ($event.target as HTMLSelectElement).value })"
          >
            <option v-for="r in RECITERS" :key="r.id" :value="r.id">
              {{ r.name }} — {{ r.style }}
            </option>
          </select>
        </div>

        <div class="field-group">
          <label class="field-label" for="rate-select">{{ t('speedLabel') }}</label>
          <select
            id="rate-select"
            class="select"
            :value="profile.playbackRate"
            @change="updateProfile({ playbackRate: Number(($event.target as HTMLSelectElement).value) })"
          >
            <option :value="0.75">0.75×</option>
            <option :value="0.85">0.85×</option>
            <option :value="1">1.0×</option>
          </select>
        </div>
      </div>

      <div class="row" style="justify-content: space-between;">
        <div class="stack" style="gap: 0.45rem;">
          <label class="row" style="cursor: pointer;">
            <input
              type="checkbox"
              :checked="profile.focusMode"
              @change="updateProfile({ focusMode: ($event.target as HTMLInputElement).checked })"
            />
            <span class="muted">{{ t('focusModeLabel') }}</span>
          </label>
          <label class="row" style="cursor: pointer;">
            <input
              type="checkbox"
              :checked="profile.pauseFriendlyVad"
              @change="updateProfile({ pauseFriendlyVad: ($event.target as HTMLInputElement).checked })"
            />
            <span class="muted">{{ t('vadLabel') }}</span>
          </label>
        </div>

        <div class="row">
          <span class="field-label">{{ t('tilawaModelLabel') }}:</span>
          <button
            type="button"
            class="btn btn-sm"
            :class="{ 'btn-primary': profile.modelTier === 'lite' }"
            @click="updateProfile({ modelTier: 'lite' })"
          >
            Lite (25 MB)
          </button>
          <button
            type="button"
            class="btn btn-sm"
            :class="{ 'btn-primary': profile.modelTier === 'full' }"
            @click="updateProfile({ modelTier: 'full' })"
          >
            Full (68 MB)
          </button>
        </div>
      </div>
    </section>

    <section v-if="lessons.length > 0 || dauraSessions.length > 0 || studentLogs.length > 0" class="card stack">
      <h3 style="margin: 0;">{{ t('progressTracker') }}</h3>
      <p class="muted" style="margin: 0;">
        {{ lessons.length }} local lessons · {{ dauraSessions.length }} Daura sessions
        <template v-if="role === 'student'"> · {{ studentLogs.length }} synced Ustad log(s)</template>
      </p>
    </section>
  </div>
</template>
