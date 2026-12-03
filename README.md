# Hifz & Daura Companion

> **An open-source, offline-capable Quran reading, memorization, and revision companion** built for *Hafiz-e-Quran* students, *Huffaz*, independent learners, and *Ustads*.

[![Nuxt 4](https://img.shields.io/badge/Nuxt-4-00DC82?logo=nuxtdotjs&logoColor=white)](https://nuxt.com/)
[![Vue 3](https://img.shields.io/badge/Vue-3-4FC08D?logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Bun](https://img.shields.io/badge/Bun-1.x-000000?logo=bun&logoColor=white)](https://bun.sh/)

---

## Why This Project Exists

Students studying for *Hifz-e-Quran*—and *Huffaz* maintaining their memorization through *Daura*—need structured, calm, distraction-free practice between classes with their Ustad:

1. **Nazira (Reading & Tajweed Foundation):** Listen to a master Qari, repeat, and read aloud from the Mushaf until fluent.
2. **Sabaq (Daily New Memorization):** Listen to a manageable daily portion (5–10 ayahs or custom range), practice with the Mushaf visible, and test from memory with the text hidden.
3. **Daura (Revision):** Recite memorized portions from memory with either interactive **Luqmah** hints (next word or previous ayahs) or **Silent Saathi Mode** (zero interruptions, post-session slip report).

It is also designed to be **accessible and welcoming** for independent learners without a teacher nearby and for neurodivergent learners who benefit from calm, predictable, non-judgmental pacing.

---

## Key Features

- **Three Learning Tracks:** Dedicated flows for **Nazira**, **Sabaq** (`/sabaq`), and **Daura** (`/daura`).
- **On-Device Voice Recognition:** Powered by [`@tilawa/core`](https://www.npmjs.com/package/@tilawa/core) and `onnxruntime-web` (WASM) directly in the browser—no audio leaves the user's device.
- **Qari Audio Playback:** Listen-and-repeat loops with master reciters (ayah-by-ayah or whole-portion).
- **Teacher / Ustad Portal (`/teacher`):** Manage student profiles, assign daily *Nazira* / *Sabaq* / *Daura* portions, and review student logs.
- **6-Language UI (LTR & RTL):** English, Urdu (`اردو`), Bangla (`বাংলা`), Malayalam (`മലയാളം`), Tamil (`தமிழ்`), and Arabic (`العربية`).
- **Lightweight Persistence:** SQLite (`better-sqlite3`) for teacher/student accounts, assignments, and practice logs.
- **PWA & Docker Ready:** Offline-capable PWA configuration and production Docker setup in `deploy/`.

---

## Tech Stack

- **Framework:** Nuxt 4 + Vue 3 + TypeScript
- **Speech / Recitation Alignment:** `@tilawa/core` v2 + `onnxruntime-web`
- **Database:** SQLite via `better-sqlite3` (`server/db/sqlite.ts`)
- **Runtime / Package Manager:** Bun
- **Styling:** `@astryxdesign/core` + custom CSS (`app/assets/css/main.css`)

---

## Getting Started (Local Development)

### Prerequisites
- [Bun](https://bun.sh/) installed (`bun --version`)
- Python 3 + `make` + `g++` (only if `better-sqlite3` needs native compilation on your platform)

### Setup & Run

```bash
git clone https://github.com/afzallent/hifz-companion.git
cd hifz-companion
bun install
bun run dev
```

The app starts at **http://localhost:3002**.

### Production Build

```bash
bun run build
bun .output/server/index.mjs
```

### Docker Deployment

```bash
cd deploy
docker compose up -d --build
```

---

## Documentation

Detailed design and architecture notes live in [`docs/`](./docs):

- [Program Design (`PROGRAM_DESIGN.md`)](./docs/PROGRAM_DESIGN.md) — *Nazira*, *Sabaq*, *Daura*, *Luqmah* hints, and *Silent Saathi Mode*
- [Architecture & Plan (`ARCHITECTURE_AND_PLAN.md`)](./docs/ARCHITECTURE_AND_PLAN.md) — Stack, `@tilawa/core` integration, and data model
- [Accessibility & Inclusive UX (`ACCESSIBILITY_AND_INCLUSIVE_UX.md`)](./docs/ACCESSIBILITY_AND_INCLUSIVE_UX.md) — Calm UX, offline-first, and accommodations
- [Assumptions & Learnings (`ASSUMPTIONS_AND_LEARNINGS.md`)](./docs/ASSUMPTIONS_AND_LEARNINGS.md) — Technical constraints and open questions

---

## Contributing

Contributions are warmly welcomed—whether you are a developer, designer, *Qari*, *Hafiz*, *Ustad*, or translator!

### Ways to Help
- **UI & UX:** Improve mobile responsiveness, Mushaf typography, and calm accessibility cues.
- **Translations (`app/composables/useI18n.ts`):** Refine existing translations (English, Urdu, Bangla, Malayalam, Tamil, Arabic) or add new languages.
- **Pedagogy & Testing:** Test *Nazira* / *Sabaq* / *Daura* flows with real students and share feedback via Issues.
- **Voice & Audio:** Help tune recitation matching, Qari audio sources, and offline caching.
- **Bug Fixes & Features:** Pick up an open issue or propose an enhancement.

### How to Contribute
1. **Fork** the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. **Make your changes** and verify the build passes (`bun run build` and `bun run typecheck`).
3. **Commit** with a clear message and open a **Pull Request** describing what changed and why.

> If you're unsure where to start, open an issue to discuss your idea—we'd love to collaborate!
