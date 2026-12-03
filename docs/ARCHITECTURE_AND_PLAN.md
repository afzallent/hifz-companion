# Architecture & Implementation Plan

---

## 1. Repo Isolation & Tech Stack

This application is **logically separate** from `mal-quran` (Malayalam Tafsir & Durus), while reusing the same proven stack and shared hosting capability:

- **Framework:** Nuxt 4 + Vue 3 + TypeScript (`bun` workspace)
- **Speech / Recitation Engine:** `@tilawa/core` v2 (`^2.0.1`) — 100% on-device WebAssembly/ONNX inference; mic audio never leaves the browser.
- **PWA / Offline:** `@vite-pwa/nuxt`
- **Quran Text & Metadata:** Quran Foundation API / Tanzil Uthmani + IndoPak word-indexed text (aligned with `@tilawa/core`'s `WordRef { surah, ayah, word }`).
- **Recitation Audio (*Tilawa*):** Quran Foundation audio / EveryAyah CDN (Al-Husary, Al-Minshawi, Alafasy) with ayah-level caching.

### Clean Boundary for Future Repo Split
To make splitting into a standalone repository trivial later:
- Create a **separate Nuxt workspace** at `hifz-companion/` (registered in root `package.json` workspaces alongside `mal-quran`).
- **Zero imports** from `mal-quran/` (no shared Malayalam tafsir types, components, or routes).
- Own `nuxt.config.ts`, `package.json`, `app/pages/`, `app/composables/`, `app/components/`, and `server/api/` (or static JSON assets).
- Can be deployed independently (e.g. `hifz.thauba.com` or `/hifz` subpath via `NUXT_APP_BASE_URL`).

---

## 2. `@tilawa/core` v2 Integration Design

From inspecting `@tilawa/core/dist/` (`session.d.ts`, `runtime/session.d.ts`, `engine/events.d.ts`):

- **Session Mode:** Use `tilawa.startMemorization({ surah, fromAyah, toAyah }, policy)` for both **Sabaq** and **Daura** (when a range/Juz/Surah is declared), and `tilawa.startFreeRecitation()` if the user wants open-ended tracking.
- **Position Tracking (`PositionEvent`):**
  - `expected: WordRef | null` (`{ surah, ayah, word }`) gives us the **exact next expected word** for the *Luqmah* (Next Word) button in Daura!
  - `observed: PositionCandidate[]` tells us where the reciter currently is and their `confidence` / `per`.
  - `state`: `"acquiring" | "locked" | "ambiguous" | "lost"`.
- **Mistake & Clarity Tracking (`CheckerEvent`):**
  - `state`: `"suspected" | "confirmed" | "resolved" | "uncertain"`
  - `errorClass`:
    - `MemorizationErrorClass`: `"wrong_word" | "omitted_word" | "added_word" | "skipped_passage"`
    - `PronunciationErrorClass`: `"short_vowel" | "missing_shadda" | "madd_natural"` and 8 consonant confusion classes (`"consonant_h_ha"`, `"consonant_ain_hamza"`, `"consonant_sad_sin"`, `"consonant_dad_dal"`, `"consonant_ta_ta"`, `"consonant_qaf_kaf"`, `"consonant_dhal_zay"`, `"consonant_tha_sin"`).
  - `session.mistakes()` returns confirmed errors at the end of a session—ideal for **Silent Saathi Mode** and **Stage 3 Memory Test**.

### Shared Composable: `useTilawaSession`
Encapsulates:
- Lazy model loading (`createTilawa`, progress %, `lite` vs `full` model tier selection)
- Microphone preparation & cleanup (`prepareMicrophone`, `listen`, `dispose`)
- Reactive streams for `expectedWord`, `trackerState`, `liveWordIssues`, and `finalMistakes`

---

## 3. Data Model (Local-First)

Start with **IndexedDB / `localStorage`** (zero login friction for students/children), structured cleanly so a backend sync (e.g. SQLite/Postgres for Ustad dashboards) can be added later:

```typescript
interface StudentProfile {
  track: 'nazira' | 'hifz'
  ustadApprovedNazira: boolean
  defaultPortionSize: 5 | 10 | number
  defaultListenRepeats: number // default 5
  preferredReciterId: string
  modelTier: 'lite' | 'full'
}

interface LessonRecord {
  id: string
  track: 'nazira' | 'hifz'
  surah: number
  fromAyah: number
  toAyah: number
  stageReached: 'listen' | 'practice' | 'test' | 'passed'
  listenRepeatsCompleted: number
  attempts: AttemptSummary[]
  completedAt?: string
}

interface DauraSessionRecord {
  id: string
  startRef: { surah: number; ayah: number }
  endRef: { surah: number; ayah: number }
  mode: 'interactive' | 'silent'
  hintsUsed: Array<{ wordRef: WordRef; type: 'next_word' | 'prev_ayahs' }>
  mistakes: Array<{
    wordRef?: WordRef
    errorClass: string
    state: string
    timeMs: number
  }>
  durationMs: number
  createdAt: string
}
```

---

## 4. AI Coaching & Improvement Suggestions

To keep the app **fast, private, and offline-capable** while still giving smart suggestions:
1. **Deterministic Analyzer (Always Available Offline):**
   - Aggregates `CheckerEvent` mistakes by ayah and `errorClass`.
   - Compares current session against prior `DauraSessionRecord`s on overlapping ayahs to compute **improvement deltas** (fixed ayahs vs. recurring weak spots).
   - Generates rule-based coaching tips (e.g., *"3 missed shaddas in Surah Al-Mulk 1–5 — listen to Al-Husary at 0.85× speed and focus on doubled letters"*).
2. **Optional AI Summary Layer (Online Enhancement):**
   - Sends **only** the structured JSON summary (ayah numbers, error classes, historical delta—never audio) to an LLM endpoint to produce natural, encouraging Ustad-style study advice.

---

## 5. Phased Implementation Roadmap

### Phase 1 — Workspace, Core Engine & Offline Foundation
- Scaffold `hifz-companion/` Nuxt 4 workspace in `package.json` with `@vite-pwa/nuxt` configured for offline-first app shell & Quran text.
- Build Quran word-indexed data loader (Quran Foundation / Tanzil) + Qari audio player with A–B repeat counter (`1..N`) and **per-Surah / per-Juz offline audio caching** (Cache API / IndexedDB).
- Build `useTilawaSession` composable wrapping `@tilawa/core` `startMemorization`, with one-time download & persistent browser caching of the `lite` (25 MB) / `full` (68 MB) ONNX model.

### Phase 2 — Nazira & Sabaq Flow (`/sabaq`)
- Onboarding / Track selector (**Nazira** vs. **Hifz — Ustad Approved**) + local student profiles.
- 3-stage stepper UI (**Listen 5×** → **Practice with Clarity Check** → **Memory Test** for Hifz), including micro-portions (1–3, 5, 10 ayahs) and cumulative chaining (`1`, `1+2`, `1+2+3`).
- Auto-progression to next portion on pass, fully functional offline once model + Surah audio are cached.

### Phase 3 — Daura & Silent Saathi Mode (`/daura`)
- Range/start picker (Juz, Surah, Page, or Ayah).
- **Interactive Mode:** Hidden Mushaf + **Next Word (*Luqmah*)**, **+1 Word**, and **Previous 1–2 Ayahs** controls driven by `PositionEvent.expected`.
- **Silent Saathi Mode:** Distraction-free recording + post-session **Daura Report**, trend comparison, and deterministic offline improvement suggestions.

### Phase 4 — Teacher/Parent Readiness & Inclusive UX Polish
- Low-sensory & distraction-free Focus Mode, single-ayah isolation view, and configurable pause tolerance (`SessionPolicy.confirm`).
- Optional online AI coaching summary endpoint + exportable progress report for the Ustad.

### Phase 5 — Asynchronous Online Classes (Future)
- Capture student's final test audio via `TilawaSession.onAudio()` (16 kHz PCM → Opus/WAV/MP3) alongside the `CheckerEvent` report.
- Ustad assignment & async review queue (Ustad assigns portion → student practices & submits recording → Ustad listens & approves next portion without needing a live 1:1 slot).
- *Long-term exploratory note:* Full autonomous AI *Tajweed* grading (replacing Ustad sign-off) is **out of scope** for now and would require dedicated *makharij*/*tajweed* acoustic models beyond `@tilawa/core` v2.
