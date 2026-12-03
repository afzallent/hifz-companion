<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  levelDb: number
  active: boolean
}>()

const BAR_COUNT = 16
const bars = ref<number[]>(Array.from({ length: BAR_COUNT }, () => 8))

watch(
  () => props.levelDb,
  (db) => {
    if (!props.active) {
      bars.value = Array.from({ length: BAR_COUNT }, () => 8)
      return
    }
    const clamped = Math.max(-60, Math.min(0, db))
    const pct = Math.round(((clamped + 60) / 60) * 100)
    // Shift history left and append scaled bar height (8%..100%)
    const height = Math.max(8, Math.min(100, pct))
    bars.value = [...bars.value.slice(1), height]
  }
)
</script>

<template>
  <div class="voice-meter" aria-label="Voice input level">
    <div
      v-for="(h, idx) in bars"
      :key="idx"
      class="voice-meter-bar"
      :style="{ height: `${h}%`, opacity: active && h > 15 ? 0.9 : 0.3 }"
    />
  </div>
</template>

<style scoped>
.voice-meter {
  display: inline-flex;
  align-items: flex-end;
  gap: 3px;
  height: 28px;
  padding: 4px 8px;
  border-radius: 8px;
  border: 1px solid var(--color-border, #e5e5e5);
  background: var(--color-background-surface, #ffffff);
}

.voice-meter-bar {
  width: 3px;
  min-height: 3px;
  border-radius: 2px;
  background: var(--color-accent, #1b1b1b);
  transition: height 0.08s ease, opacity 0.12s ease;
}
</style>
