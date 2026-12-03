# Program Design: Nazira, Sabaq & Daura

This document describes how a student progresses through the program from early *Nazira* reading to *Hifz* (*Sabaq*) and post-Hifz *Daura* revision.

---

## 1. The Three Tracks

Students select their current track at onboarding (and can switch or advance anytime):

```text
┌────────────────────────────────────────────────────────────────────┐
│ TRACK 1: NAZIRA (Reading & Tajweed Foundation)                     │
│ Prerequisite before Hifz. Mushaf is ALWAYS visible.                │
│ Flow: [1. Listen & Repeat (5x)] ──▶ [2. Read Aloud & Clarity Check]│
└───────────────────────────────┬────────────────────────────────────┘
                                │ Ustad approves Nazira / Tajweed
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│ TRACK 2: HIFZ — SABAQ (Daily New Memorization)                     │
│ Unlocked after Ustad's Nazira approval.                            │
│ Flow: [1. Listen (5x)] ─▶ [2. Practice (Visible)] ─▶ [3. Test (Hidden)]
└───────────────────────────────┬────────────────────────────────────┘
                                │ Portions memorized
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│ TRACK 3: DAURA (Revision of Memorized Portions)                    │
│ Continuous memory recitation from any Juz / Surah / Ayah.          │
│ Modes: [Interactive Luqmah] or [Silent Saathi (No Interruptions)]  │
└────────────────────────────────────────────────────────────────────┘
```

### Why Nazira and Hifz Are Separated
In traditional *Hifz* madrasas, a student does **not** begin memorizing (*Hifz*) until they can read the Quran fluently with *Tajweed* (*Nazira*) and receive their Ustad’s approval (often after completing several Juz of *Nazira*). Separating **Nazira** from **Hifz** ensures the app never pushes a beginner into hidden-text memorization tests prematurely.

### Self-Paced & Accessible Learning (No Ustad Required)
While the program is designed to pair naturally with an Ustad, **none of the tracks should hard-lock a learner out**:
- **Independent Learners:** Anyone starting from zero without access to a teacher can choose **Nazira**, **Hifz (Sabaq)**, or **Daura** at their own pace and act as their own judge.
- **Neurodivergent / Special-Needs Learners:** Students with autism or learning differences often benefit from a calm, predictable, non-judgmental environment where they can hear a verse 5–20× without anyone losing patience. UI design should keep feedback gentle, avoid harsh buzzers or red-flash penalties, and allow full control over speed, repeats, and pacing.

### Asynchronous Online Ustad (Future Phase)
For online Hifz classes across time zones or larger student cohorts:
- The Ustad assigns a portion; the student uses the app to listen, practice, and test.
- When ready, the student **records their final recitation** inside the app and submits the audio + `@tilawa/core` pre-check summary to the Ustad for asynchronous review—eliminating live scheduling bottlenecks.

---

## 2. Track 1 & 2: Portion-Based Lesson Flow (*Nazira* & *Sabaq*)

### Lesson Configuration
- **Starting Point & Capacity:** Pick Surah + starting Ayah and a portion size matching the student’s capacity:
  - **5 Ayahs** (younger / beginner)
  - **10 Ayahs** (standard)
  - **Custom range** (`fromAyah` – `toAyah`)
- **Qari Selection:** Choose a master reciter (e.g., Al-Husary for clear slow *murattal*, Al-Minshawi, or Alafasy).
- **Listen Repeats:** Configurable target repeat count (default **5×**).

### Stage 1 — Listen & Repeat (*Sama'ah*)
- Plays the Qari’s recitation of the selected portion.
- Supports **Ayah-by-Ayah loop (5× per ayah)** or **Whole-Portion loop (5×)**.
- Displays a clear repeat counter (`Repeat 2 of 5`) and highlights the currently playing ayah on the Mushaf.
- Student can replay as many times as needed or advance to Stage 2 whenever ready.

### Stage 2 — Guided Practice (*Mushaf Visible + Clarity Check*)
- The Arabic text remains **visible**.
- Student recites aloud while `@tilawa/core` tracks word-by-word using `startMemorization({ surah, fromAyah, toAyah })`.
- **Feedback shown:**
  - Live word highlight following the reciter.
  - Word accuracy flags (`wrong_word`, `omitted_word`, `added_word`).
  - Pronunciation / clarity hints (`missing_shadda`, `madd_natural`, `short_vowel`, and confusable letter pairs like *ḥā/hā*, *ṣād/sīn*, *qāf/kāf*, *ʿayn/hamza*).
- **Looping:** Tapping any flagged ayah plays the Qari’s audio for that exact ayah so the student can imitate and retry immediately.
- **End of Nazira:** In *Nazira* track, passing Stage 2 completes the lesson and advances to the next portion.
- **Transition to Stage 3 (Hifz only):** In *Hifz (Sabaq)* track, when the student feels ready, they tap **"I'm Ready to Test"**.

### Stage 3 — Memory Test (*Sabaq Check — Hifz Only*)
- **Mushaf is hidden** (with an optional *Reveal-word-as-you-recite* toggle for confidence, or fully blind).
- Student recites the entire portion from memory.
- `@tilawa/core` evaluates the recitation and produces a **Sabaq Readiness Report**:
  - **Pass ("Ready for Ustad"):** 0 confirmed memorization errors → marks portion complete, logs it for future revision (*Sabqi*), and queues the next portion (e.g. `1–5` → `6–10`).
  - **Needs Practice:** Lists the exact ayahs/words missed or mispronounced, with one-tap **"Drill Flagged Ayahs"** (returns to Stage 1/2 for those ayahs) and **"Re-test"**.

---

## 3. Track 3: *Daura* (Revision Companion)

*Daura* is for Huffaz (or advanced Hifz students) revising memorized Juz, Surahs, or pages.

### Setup
- Pick where to start: **Juz**, **Surah**, **Page**, or **Surah + Ayah**.
- Choose one of two *Saathi* (companion) modes:

### Mode A — Interactive *Saathi* (On-Demand *Luqmah* Hints)
- **Mushaf is hidden by default.**
- `@tilawa/core` tracks word position live (`PositionEvent.expected` / `observed`) without showing text.
- When the reciter pauses or forgets what comes next, they have a progressive **Luqmah (Prompt) Ladder**:
  1. **Next Word (*Luqmah*):** Reveals **only the next expected word** so their memory catches and they can continue.
  2. **Step-by-Step Reveal:** Each additional tap reveals **one more word** (or the rest of the current ayah).
  3. **Previous 1–2 Ayahs:** Reveals the preceding 1 or 2 ayahs they just recited so they can regain their flow/anchor without spoiling upcoming ayahs.
- Once they resume reciting, hints fade/hide automatically.

### Mode B — Silent *Saathi* (Non-Prompting Mode)
- **Zero interruptions:** No popups, no sound cues, no live error badges—even if the reciter makes mistakes or skips a word/ayah. Concentration and rhythm are never broken.
- **Background logging:** `@tilawa/core` silently records all confirmed `CheckerEvent` issues (`wrong_word`, `omitted_word`, `added_word`, `skipped_passage`, plus pronunciation hints) with timestamps and ayah references.

### End-of-Session *Daura* Report (Both Modes)
When the reciter finishes and taps **Stop**:
1. **Accuracy & Coverage Summary:** Range covered, total ayahs recited, hints used (if Interactive), and overall accuracy.
2. **Slip & Skip Breakdown:** Exact verses/words that were missed, swapped, or skipped—plus one-tap Qari playback for each flagged ayah.
3. **Progress Over Time:** Compares this session with previous *Daura* attempts on the same Juz/Surah (e.g., *"Ayahs 14–16 were missed last time and recited cleanly today"*).
4. **Improvement Suggestions:** Actionable practice recommendations (e.g., recurring *mutashabihat* slips, repeated *madd*/*shadda* issues, or a one-tap **"Practice Weak Ayahs in Sabaq Mode"** button).
