# Hifz & Daura Companion — Documentation Index

> **Status:** Planning & Architecture (`feat/hifz-sabaq-companion`)  
> **Scope:** Standalone Quran memorization (*Nazira*, *Sabaq*, *Daura*) web application sharing the tech stack and libraries of this monorepo (Nuxt 4, Vue 3, TypeScript, `@tilawa/core` v2, Bun), designed with clean boundaries so it can be split into its own repository later.

---

## Why This Exists

Students studying for *Hafiz-e-Quran*—and Huffaz maintaining their memorization through *Daura*—need structured daily practice between classes with their Ustad:

1. **Before Hifz (*Nazira*):** Listen to a master Qari, repeat, and read aloud accurately from the Mushaf until the Ustad approves their *Tajweed* and fluency.
2. **During Hifz (*Sabaq*):** Listen to a manageable daily portion (5–10 ayahs), practice reading it clearly, and verify it from memory before reciting to the Ustad.
3. **Revision (*Daura*):** Recite memorized Juz/Surahs from memory with either on-demand *Luqmah* hints (next word or previous 1–2 ayahs) or a completely silent *Saathi* mode that logs slips for a post-session report.

This project is **independent** of the Malayalam Tafsir (`mal-quran`) domain: it has no dependency on Malayalam translations, *Durus*, or Tafsir notes, and is designed as a clean Arabic/English-first (and extensible) Hifz companion.

---

## Documents

| Document | Purpose |
| :--- | :--- |
| [PROGRAM_DESIGN.md](./PROGRAM_DESIGN.md) | Complete pedagogical flow: **Nazira**, **Hifz (Sabaq)**, **Daura**, *Luqmah* hint ladder, **Silent Saathi Mode**, and post-session reports. |
| [ARCHITECTURE_AND_PLAN.md](./ARCHITECTURE_AND_PLAN.md) | Tech stack, monorepo isolation for future repo split, `@tilawa/core` v2 integration, Quran text/audio sources, data model, and phased build plan. |
| [ACCESSIBILITY_AND_INCLUSIVE_UX.md](./ACCESSIBILITY_AND_INCLUSIVE_UX.md) | Offline-first design, ADHD/autism/dyslexia/speech accommodations, cumulative chaining, and shared-device local profiles. |
| [ASSUMPTIONS_AND_LEARNINGS.md](./ASSUMPTIONS_AND_LEARNINGS.md) | Key technical/pedagogical assumptions, `@tilawa/core` capabilities & boundaries, browser/offline constraints, and open questions. |
| [KHATAM_APP_IDEA.md](./KHATAM_APP_IDEA.md) | Concept notes for a separate, standalone Quran Khatam (cover-to-cover) companion app. |
