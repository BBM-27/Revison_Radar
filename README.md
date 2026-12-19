# Revision Radar

**IAIB 2026 · Screening Project (StudySprint)**

Revision Radar turns daily study logs into clear, actionable feedback. It tracks where the last 7 days of study time actually went, highlights neglected and lowest-confidence subjects, measures progress toward a weekly study-hours goal, and adds a calm **Study Zone** with a live pixel-art study room, focus timer, and unified **Exams, Syllabus & AI Coach** hub.

- **Live app:** _add your deployed HTTPS link here (test it in an incognito window first)_
- **Explanation video:** _add your unlisted YouTube or Google Drive link here (2–3 min)_
- **Author:** _your name and school_

No login, no sign-up required. Anyone with the link can open it immediately, and all study logs, goals, exams, and syllabus plans are saved locally in the browser (`localStorage`).

---

## Screenshots

_Add 3–4 screenshots in a `screenshots/` folder before submitting:_

- Dashboard (laptop & phone)
- Log session modal with 1–5 confidence selector & History
- Detailed Analytics (KPIs, confidence distribution, subject & topic breakdown)
- Study Zone (16-bit animated pixel room, real-time sky, vinyl music disks, focus clock)

---

## The Six Required Features (IAIB 2026)

| # | Feature | How Revision Radar implements it |
|---|---------|----------------------------------|
| F1 | **Add an entry** | Modal/inline form with **Date**, **Subject** (presets + custom subject), **Topic** (optional), **Minutes studied**, and **Confidence (1–5: Lost → Mastered)**. Rejects blanks, future dates, impossible calendar dates, zero/negative/fractional minutes, and values over 1,440 minutes with inline error messages. |
| F2 | **Saved history** | All sessions are displayed newest first and persisted in `localStorage` so records remain intact across page refreshes and browser restarts. |
| F3 | **Edit and delete** | Edit and delete buttons on every session row (in both Dashboard latest sessions and History). Editing reopens the session in the form; deleting asks for confirmation. Dashboard totals, charts, goal progress, streak, and alerts update immediately. |
| F4 | **Filter or search** | Search input (subject, topic, date, or confidence label), subject dropdown, From/To date range, and quick presets (`All time`, `Last 7 days`, `Last 30 days`). |
| F5 | **Goal and dashboard** | Set or edit the weekly study-hours goal directly on the **Dashboard** (inline editor + quick `5h / 10h / 15h / 20h` presets). Dashboard displays total hours in the last 7 days, circular goal progress ring, **Study time per subject** bar chart, **Weakest subject** card, today's study time, study streak, and latest sessions. |
| F6 | **Smart alerts** | Always visible on the **Dashboard** and in the **Notifications** slide-out drawer. Shows exact date-based inactivity alerts (*"You haven't studied Science for 3 days. Time to revise it!"*) and weekly shortfall calculations (*"You're 7 hours short of this week's target."*) with one-click action buttons. |

---

## How Numbers Are Calculated

- **"This week"** always means the **last 7 days including today and the 6 days before it** (`lastSevenDaysStart` in `src/lib/study.ts`).
- **Weakest subject** is determined by the lowest recorded confidence (1–5), breaking ties by lower average confidence and then less time studied.
- **Neglected subjects** are subjects whose most recent session was **3 or more days ago**.
- **Streak** counts consecutive calendar days with at least one session ending today or yesterday.
- Dates are stored as local `YYYY-MM-DD` strings (never shifted through UTC via `toISOString()`).

---

## Optional Extras & Bonus Features

1. **Study Zone (`activeTab === "study"`):**
   - Procedural **`224 × 168` 16-bit pixel-art study room** rendered on HTML5 Canvas with an animated character (writing in notebook with moving pencil & ink strokes, typing on laptop with scrolling code, sipping steaming coffee), rotating wall radar, swaying plant, flickering lantern, drifting dust motes, and a **real-time desk clock**.
   - Window sky automatically syncs to **real local time** (`Sunrise`, `Daylight`, `Sunset`, `Night`).
   - **Vinyl Music Disk Player** with 4 cropped circular disk artworks (*Celestial Rain*, *Midnight Plane*, *Deep Focus*, *Orbital Lo-Fi*), smooth spinning animation while playing, and a **5th custom audio upload slot** (`accept="audio/*"`).
   - **Live Digital Clock** and **Compact Focus Clock** (`-5m`, `15m`, `25m`, `45m`, `+5m`, Start/Pause/Reset/Log).
2. **Unified Exams, Syllabus & AI Coach (`Tools` tab):**
   - Shared form for **Exam Countdown** and optional **Syllabus Upload** (`.pdf`, image, `.txt`/`.md`/`.csv`, or pasted text).
   - AI extracts subjects, chapters, key focus notes, difficulty estimates (`Hard`/`Medium`/`Easy`), recommended practice minutes scaled to the exam date, and routine suggestions — with interactive chapter checkboxes and exam goal progress tracking.
   - **Focus Timer** that sends elapsed minutes straight to the session log form.
3. **Detailed Analytics (`Analytics` tab):**
   - Summary KPIs (avg session, avg confidence, strongest subject, peak day).
   - Full subject & 7-day daily rhythm charts.
   - Confidence distribution (`1/5` to `5/5`).
   - **Subject & topic breakdown cards** showing every topic studied per subject and how many times (`N×`).
4. **Live Voice Assistant & Study Coach:**
   - Hands-free talking mode with curved cloud audio visualizer, visible mic permission prompt (`Allow mic` / `Retry mic`), and an always-visible **prompt box**.
   - Spoken responses via Web Speech Synthesis and server-proxied AI (`/api/coach`).
5. **Study streak, subject dumpling avatars, & CSV export.**

---

## Running Locally

```bash
npm install
npm run dev      # development server at http://localhost:5173/
npm run build    # production build in dist/
```

### Environment Variables (Optional, for AI features)

No API keys are required to use core features (logging, history, filters, charts, alerts, Study Zone, music player, timers). For live AI syllabus analysis and voice chat, copy `.env.example` to `.env.local` (never commit `.env.local`):

```env
GEMINI_API_KEY=your_gemini_key_here
GROQ_API_KEY=your_groq_key_here
```

For production on **Vercel** / **Netlify**, set these keys in the hosting provider's environment variables dashboard so `/api/coach` keeps secrets server-side and enables **HTTPS** (required by mobile browsers for live microphone access).

---

## Project Structure

```text
api/
  coach.js                          Serverless proxy for AI coach, voice & syllabus analysis
public/
  study-zone/disks/                 Cropped circular vinyl artworks (rain, piano, drone, lofi)
  study-zone/                       Reference pixel room assets
src/
  App.tsx                           Main tabbed app (Dashboard, History, Analytics, Tools, Study Zone)
  components/
    LogForm.tsx                     Session log & edit form with 1–5 confidence selector
    LandingScreen.tsx               3D celestial entrance screen
    CelestialClock.tsx              Dashboard mechanical & digital clock
    PixelStudyRoom.tsx              Procedural 224×168 16-bit animated pixel study room
    StudyZoneModal.tsx              Dedicated Study Zone tab (room, digital/focus clocks, vinyl disks)
    ExamAiHub.tsx                   Unified Exams, Syllabus & AI Coach hub
    SyllabusPlanner.tsx             Shared Exam Countdown + AI Syllabus Upload & tracker
    AiCoach.tsx                     AI Study Coach panel
    Bonus.tsx                       Focus timer & standalone ExamCountdown helper
    LiveAssistantModal.tsx          Live voice dock, visualizer & always-visible prompt box
    SubjectDumpling.tsx             Per-subject illustrated dumpling avatars
  lib/
    study.ts                        Data model, local date helpers, calculations & sample data
    studyMusic.ts                   Web Audio API generative study music engine
    useHandsFreeVoice.ts            Hands-free mic capture, VAD & permission flow
    speech.ts                       Browser speech synthesis helpers
```

---

## Tools, Libraries & AI Used

- **React 19** & **TypeScript** — UI and typed data model
- **Vite 7** — development server, proxy middleware, and production build
- **Tailwind CSS v4** — styling and theme tokens (`src/index.css`)
- **Lucide React** — line icons
- **Google Fonts** — `Fraunces`, `Cinzel Decorative`, `Syne`, `DM Sans`, `DM Mono`
- **Web Audio API & Canvas 2D** — generative study music, audio visualizer, celestial background, and procedural 16-bit pixel room
- **Gemini API & Groq API** (server-side via `/api/coach`) — AI study coach, voice transcription, and syllabus parsing
- **AI coding assistants** — used to help draft components, iterate on UI/animations, and audit requirements against the IAIB 2026 specification.

---

## Privacy & Data Safety

- Zero API keys, passwords, or secrets are stored in this repository (`.env.local` is git-ignored).
- All personal study entries, goals, exams, and syllabus checklists stay in the user's browser (`localStorage`).
- Sample data is fictional and generated relative to the current local date so the 7-day window and alerts are always accurate.
