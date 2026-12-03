# Assumptions, Learnings & Boundaries

This document captures key technical and pedagogical assumptions we are making before writing code, along with what we learned from inspecting `@tilawa/core` v2.0.1.

---

## 1. Pedagogical Assumptions

1. **Ustad Remains the Authority:**
   - The app is a **preparation and revision companion**, never a replacement for a human Ustad.
   - **Nazira → Hifz gating** relies on an explicit student/parent confirmation (*"My Ustad approved my Nazira / Tajweed"*).
2. **Portion Sizes:**
   - Defaulting to **5 ayahs** or **10 ayahs** covers most daily *Sabaq* capacities, with custom range support for longer or shorter ayahs (e.g. Ayah al-Kursi or short Juz Amma surahs).
3. **Daura Flow:**
   - Interrupting a Hafiz mid-recitation breaks focus; therefore **Silent Saathi Mode** must emit **zero** live alerts and defer all feedback to the post-session report.
   - When a Hafiz *does* ask for help in Interactive Mode, showing **1 word** (*Luqmah*) or **the previous 1–2 ayahs** preserves memory recall better than revealing the current ayah.

---

## 2. Technical Learnings from `@tilawa/core` v2.0.1

From inspecting `mal-quran/node_modules/@tilawa/core/`:
- **Two Model Tiers:** `lite` (~25 MB) and `full` (~68 MB), running on-device in the browser via ONNX/WebAssembly.
  - *Learning:* First load requires downloading the model once (cached via PWA/IndexedDB). Default to **`full`** for best memorization and clarity accuracy, and offer **`lite`** as a fallback for low-resource or slow devices.
- **Memorization Mode Built-In:** `tilawa.startMemorization({ surah, fromAyah, toAyah })` is already part of the SDK and holds the expected bookmark steady when a reciter jumps or slips.
- **Word-Level Indexing:** `WordRef` uses `{ surah, ayah, word }` (1-based or 0-based—must be verified against `@tilawa/core`'s internal `ReferenceIndex` during Phase 1 so our displayed Arabic words align 1:1 with `WordRef`).
- **Pronunciation Classes Exist—With Limits:**
  - `@tilawa/core` v2 detects 11 pronunciation error classes (`short_vowel`, `missing_shadda`, `madd_natural`, and 8 consonant confusion pairs).
  - **Important Boundary:** It does *not* grade full classical *Tajweed* rules (e.g., *ikhfa*, *idgham*, *iqlab*, *qalqalah* degrees, or exact *madd* harakat counts like 4 vs 6 counts). UI copy should label these accurately as **"Clarity & Pronunciation Hints"**, not a formal *Tajweed* certification.

---

## 3. Data & Audio Assumptions

1. **Quran Text Alignment:**
   - `@tilawa/core` uses Tanzil-derived reference text (`README.md`). Whatever Arabic text we render for word-by-word highlighting and *Luqmah* hints must match `@tilawa/core`'s word tokenization (especially *waqf* marks, *basmala*, and *Uthmani* vs *Imla'i* spelling differences).
   - *Action in Phase 1:* Write a small verification test comparing our word list per ayah against `@tilawa/core`'s reference word count.
2. **Audio Source:**
   - Reusing EveryAyah / Quran Foundation ayah-level MP3s works well for **Stage 1 (Listen 5×)** and **one-tap ayah replay** in reports.
   - For offline use, the browser can pre-cache the current 5–10 ayah portion's MP3 files when a lesson starts.

---

## 4. Open Questions to Validate Early

1. **Word Indexing Verification:** Confirm exact `WordRef.word` indexing (0-based vs 1-based, and how `basmala` is counted) in `@tilawa/core` v2.
2. **Browsers & Mobile Mic:** Test `prepareMicrophone()` + `startMemorization()` on iOS Safari and Android Chrome (especially backgrounding/screen-lock behavior during longer *Daura* sessions).
3. **Model Size UX:** Default to `full` (68 MB) for accuracy, with `lite` (25 MB) selectable for low-resource or slow devices.
4. **AI Coaching Backend:** Decide later whether the optional AI coaching summary calls a server route in `hifz-companion/server/api/` or stays 100% client-side deterministic for v1.
