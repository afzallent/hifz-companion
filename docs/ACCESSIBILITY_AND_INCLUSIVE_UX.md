# Accessibility, Inclusive UX & Offline-First Design

This document defines how the Hifz & Daura Companion supports learners with **ADHD**, **mild autism**, **dyslexia**, **speech/working-memory differences**, and **offline/shared-device environments**—while keeping the experience calm and effective for every student.

---

## 1. Core UX Principles

1. **Zero Harsh Penalties:** Never use loud error buzzers, red flashing screens, or punitive "WRONG" badges. Use calm, neutral prompts (e.g., *"Let's listen to this word once more"*).
2. **Predictable Structure:** Every session follows the exact same step order and layout (`Listen → Practice → Check` for *Nazira/Sabaq*; `Start → Recite → Report` for *Daura*) with clear progress indicators (`Repeat 2 of 5`, `Ayah 2 of 3`).
3. **Offline-First by Default:** Once the app shell, `@tilawa/core` model, and chosen Surah/Juz audio are cached, the entire learning loop works without internet—enabling distraction-free tablet use for kids, travel, and low-connectivity areas.

---

## 2. Support for Neurodivergent & Special-Needs Learners

### ADHD (Inattentive, Hyperactive-Impulsive, Combined)
- **Micro-Portions (1–3 Ayahs):** Support **1, 2, or 3 ayahs** (or half-ayah segments for long verses) in addition to 5 and 10 ayahs so starting feels achievable and wins arrive quickly.
- **Focus-Locked Mode:** Hide sidebars, counters, and non-essential buttons during active recitation—showing only the current ayah and a minimal progress bar.
- **Short Focus Sprints:** Optional 5- or 10-minute session timer with a calm break reminder instead of open-ended sessions.
- **Movement-Friendly Voice Tracking:** Continuous `@tilawa/core` listening means restless learners don't have to sit still tapping buttons after each ayah.
- **Calm Milestones:** Quiet completion checkmarks (*"3 ayahs completed today"*) rather than overstimulating animations or noisy streaks.

### Mild Autism (Sensory & Routine Needs)
- **Low-Sensory Theme:** Soft, muted paper/sepia and calm dark themes with zero sudden audio cues or flashing transitions.
- **Consistent Voice & Pacing:** Lock in the student's preferred Qari and playback speed (e.g., Al-Husary at `0.85×`) so the auditory environment stays familiar.
- **Unlimited, Judgment-Free Repeats:** One-tap single-ayah looping (5×, 10×, 20×) with no time pressure.

---

## 3. Reading, Memory & Speech Accommodations

- **Dyslexia / Visual Crowding:**
  - **Single-Ayah Isolation View:** Show one ayah at a time with large typography, generous line spacing, and a choice of Uthmani or IndoPak script.
  - **Audio-Synced Word Highlighting:** Highlight words in sync with Qari playback so visual and auditory tracking reinforce each other.
- **Working Memory Limits:**
  - **Cumulative Chaining Mode:** Classic Hifz chaining (`Ayah 1` → `Ayah 2` → `1+2` → `Ayah 3` → `1+2+3`) so students consolidate smaller chunks before moving on.
- **Speech Hesitation / Stutter / Shyness:**
  - **Generous Pause Tolerance:** Tune `@tilawa/core`'s `SessionPolicy` (`confirm.after`) so natural pauses or hesitations aren't prematurely flagged as omitted words.
  - **100% On-Device Privacy:** Audio never leaves the device, reducing performance anxiety for shy learners.
- **Low Vision / Audio-First Learners:**
  - High-contrast mode, extra-large Arabic text, and audio-guided cues for *Listen* and *Daura* sessions.

---

## 4. Shared Devices & Offline Environments

- **Offline PWA + Surah/Juz Audio Pack Downloader:** Pre-download a Surah or Juz's Qari MP3s + `@tilawa/core` `lite` (25 MB) model so students can practice with Wi-Fi turned off.
- **Local Multi-Profile Switcher:** Lightweight local profiles (e.g. siblings or parent + child sharing one tablet) keeping separate *Nazira* / *Sabaq* / *Daura* progress cursors.
