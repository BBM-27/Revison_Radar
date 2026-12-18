# StudySprint — Smart Study Planner

**IAIB 2026 · Problem statement: StudySprint**

StudySprint turns a student's daily study logs into clear feedback. It shows where the week's study time actually went, which subject has been left alone the longest, where confidence is lowest, and how far the student is from a weekly hours goal — then it turns all of that into reminders and a concrete plan for today.

- **Live app:** _add your deployed link here (test it in an incognito window first)_
- **Explanation video:** _add your unlisted YouTube or Google Drive link here_
- **Author:** _your name and school_

No login, no sign-up, no server. Anyone with the link can open it, and everything the student logs is saved in their own browser.

## Screenshots

_Add 3–4 screenshots here before submitting. A good set is: (1) the dashboard with the goal card and alerts on a laptop, (2) the log form and history, (3) the whole app on a phone screen, and (4) the sprint tools. Save them in a `screenshots/` folder and link them like this:_

```md
![Dashboard on a laptop](screenshots/dashboard.png)
![StudySprint on a phone](screenshots/mobile.png)
```

## The six required features

| # | Feature | How StudySprint does it |
|---|---------|--------------------------|
| F1 | **Add an entry** | A form for date, subject (with a custom-subject option), topic, minutes and a 1–5 confidence rating. Blanks, future dates, impossible calendar dates, zero or negative minutes, fractional minutes and anything over 1,440 minutes are all rejected with a message that explains the fix, right under the field that needs it. |
| F2 | **Saved history** | Every session appears newest first, with older history included, and the whole list survives a refresh or reopening the browser because it's stored in `localStorage`. |
| F3 | **Edit and delete** | Pencil and bin buttons on every row. Editing reopens the session in the same form; deleting asks for confirmation first. Totals, both charts, goal progress, streak and all alerts recalculate immediately. |
| F4 | **Filter or search** | A search box (subject, topic, date or confidence word), a subject dropdown, a From/To date range and quick presets for all time, the last 7 days and the last 30 days. The result count and the total time in the current view are always on screen. |
| F5 | **Goal and dashboard** | The student sets study hours per week (presets or any value from 1 to 70). The dashboard shows a progress bar, total hours in the last 7 days, a study-time-per-subject chart, a day-by-day chart, the weakest subject and the least-studied subject. |
| F6 | **Smart alerts** | Three alerts, all derived from the saved data. The revision alert uses real dates — "You haven't studied Science for 3 days. Time to revise it!" — and turns green as soon as a recent Science session exists. The target alert calculates the exact shortfall ("You're 7 hours short of this week's target") plus the daily minutes needed to close the gap. A third alert points at the lowest confidence on record. |

## How the numbers are calculated

- **This week** means the last 7 days including today and the 6 days before it, exactly as the problem statement defines it. The date range is printed next to every weekly figure so nobody has to guess.
- **Weakest subject** is the subject with the lowest confidence ever recorded. Ties go to the lower average confidence, then to less time studied.
- **Neglected** means the subject's most recent session was 3 or more days ago. The most neglected subject leads the alert, and any others that are also due are listed underneath.
- **Streak** counts consecutive days with at least one session, ending today or yesterday.
- Dates are stored as local `YYYY-MM-DD` strings and never converted through UTC, so a session logged early in the morning in India can't slide into the previous day.

### Sample data

A first-time visitor sees a fictional student's week, generated relative to *today* so it's correct whenever the link is opened: exactly 3 hours in the last 7 days against a 10-hour goal (so the alert truthfully says 7 hours short), with Science last studied exactly 3 days ago at confidence 2/5 (so it's both the revision alert and the weakest subject). Older sessions sit outside the 7-day window to show that the boundary is respected. "Restore sample week" in the footer brings this state back at any time, and "Clear my sessions" gives a blank notebook.

## Optional extras

1. **Sprint coach** — a three-step plan for today, ordered by what the student's own data says they've neglected and found hardest. Every step shows its reasoning ("Not studied for 3 days · confidence has dipped to 2/5") and can be dropped straight into the log. It's a transparent rule-based planner that runs entirely in the browser, and the card says so — no data is sent anywhere.
2. **Focus timer** — 15/25/45-minute sprints with pause and reset. Finishing sends the subject and the actual elapsed minutes into the form, so nobody has to guess how long they studied.
3. **Exam countdown** — add an exam and see the days left, colour-coded by urgency, with advice that changes as the date approaches.
4. **Study streak, daily chart and CSV export** — for motivation, rhythm-spotting and sharing with a teacher.

## Design and mobile experience

The interface borrows from a study notebook — cream dot-grid paper, a highlighter swipe in the headline, dashed tear-lines, and one solid "sticker" colour per subject that stays consistent across the chart, the history and the coach. Everything lives on one scrolling page so no required feature hides behind a tab. On a phone, a bottom navigation bar keeps the sections one thumb-tap away (with a live alert badge), touch targets are at least 44px, and inputs use 16px text so iOS doesn't zoom in on focus.

## Running it locally

```bash
npm install
npm run dev      # start the development server
npm run build    # produce the production build in dist/
```

There are no environment variables, API keys or secrets in this project, because there's no backend to talk to.

## Project structure

```
src/
  App.tsx                  Dashboard, alerts, log form, history and coach
  components/Bonus.tsx     Focus timer and exam countdown
  lib/study.ts             Data model, date helpers, every calculation, sample data
  index.css                Notebook theme, typography and motion
```

Keeping the calculations in `lib/study.ts`, away from the interface, made it easy to check the maths on its own — including the 7-day boundary, where a session 7 days ago correctly falls *outside* the week.

## One problem I solved

_FILL THIS IN with your own words for the video — here's the honest version of the most interesting one, as a starting point:_ Sample data that's hard-coded to fixed dates breaks within a week: the "last 7 days" total drops to zero and the alerts stop making sense. I fixed it by generating the sample week relative to the current date every time a fresh browser opens the app, so the 3-day Science gap and the 7-hour shortfall are always true. Dates needed the same care — `toISOString()` converts to UTC, which shifts early-morning Indian time into the previous day, so the app builds and parses local `YYYY-MM-DD` strings itself and rejects impossible dates like 30 February.

## Tools, libraries and AI used

> **Before submitting:** replace the AI line below with the exact name of every AI assistant or app builder you used, and add anything else you used (for example a design tool, an icon source or your video editor). The rules ask for the complete list.

- **AI assistant / app builder:** _[fill this in — name and, if you know it, the model/version. Say what it helped with, e.g. drafting components and reviewing the date logic.]_
- **React 19** and **TypeScript** — the interface and the typed data model
- **Vite** — development server and production build
- **Tailwind CSS v4** — styling, with the theme defined in `src/index.css`
- **Lucide React** — icons
- **Google Fonts** — Fraunces, DM Sans and DM Mono
- No chart library: both charts are plain HTML and CSS, which keeps the bundle small and the numbers easy to label accessibly.

## Privacy

All data lives in the visitor's own browser under `studysprint.*` keys in `localStorage`. Nothing is uploaded, there are no accounts, and the only people in the sample data are fictional.

## What I'd add next

- Per-subject weekly targets, so "more Science" becomes a number rather than a feeling
- Spaced-repetition reminders that resurface a topic 1, 3 and 7 days after it's first studied
- A weekly summary a student can share with a parent or teacher
- Import from CSV, to match the existing export
