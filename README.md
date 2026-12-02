# Session question navigator

A DSH client bundle that lists every question asked in the open Session from the
conversation header, and jumps back to it when you pick it.

## Install

This repository is both the bundle and its plugin market index (format 1):

1. In DSH open **Plugins → Discover → Index sources → Add** and paste
   `https://raw.githubusercontent.com/sanywhhit/dsh-session-question-navigator/main/index.json`
2. Search for **Session question navigator**, pick the version, install.

Or install the package directly from this repository:

```
dsh plugin --profile <profile> add git+https://github.com/sanywhhit/dsh-session-question-navigator.git
```

The index pins an exact commit, so an installed copy updates only when the index
lists a newer version.

## Use

1. Open a Session that already has at least one question.
2. The conversation header gains a list button carrying this Session's question
   count, after the shipped utilities.
3. Click it: the panel lists every human question of this Session in order, each
   row labelled with its Turn number (`+` marks a question sent into a running
   Turn).
4. Pick a row. The panel closes and the transcript scrolls to that message. A
   Turn outside the loaded history window is paged in first, which may take a
   moment while the panel shows **Locating…**.
5. Narrow the list before picking — one compact row of controls under the title:
   - the **search field** filters by keyword as you type (case-insensitive
     substring; a number also matches a Turn number), and Escape in the field
     clears it first;
   - the **calendar button** opens a month grid: days that hold questions are
     dotted and clickable, the selected day and today are outlined, and the
     chevrons page through months; **All dates** under the grid clears the
     filter;
   - the **arrow button** toggles ascending (oldest first, arrow up) and
     descending (newest first, arrow down); it orders both the day groups and
     the questions inside them, while one Turn's own messages always stay in
     order so a follow-up still appears below its question;
   - the list itself is grouped by day, with the header count turning into
     `matched / total` while a filter is active;
   - with no match the panel offers **Reset filters**, and closing the panel
     clears the filters so reopening never hides questions silently.

## Languages

Every language the client offers, in one `session-question-navigator` namespace:
Simplified Chinese, English, Japanese, Spanish, French, German, Russian, and
Portuguese — 27 keys each, with identical `{placeholders}`.

- Dates follow the **DSH language**, not the operating system: `zh` formats as
  `zh-CN` (Monday-first, `今天` / `昨天` / `2026年12月` / `周一`), `ja` uses its own
  Sunday-first calendar, `es` / `fr` / `de` / `ru` / `pt` their Monday-first (or
  locale) calendars, and `en` stays Sunday-first. Any locale this bundle does
  not register falls back to English for both text and dates.
- The calendar's weekday row uses the short weekday form, which is distinct in
  all eight languages; the narrow form repeats letters in several of them.
- Plugin Manager metadata is localized: `locale/<id>.json` carries
  `meta.title` and `meta.description` for `zh`, `en`, `ja`, `es`, `fr`, `de`,
  `ru`, and `pt`. `zh` and `en` also declare `meta.detail` (`docs/DETAIL.zh.md`
  and `docs/DETAIL.md`); the other languages fall back through the language
  chain to the English detail document, whose single image is text-free.

## Behavior and limits

- It reads only the current Session: the Chat target's loaded window for full
  message text and row anchors, plus the host `turnOutline` projection so
  questions from turns that are not paged in still appear.
- Dates come from two places: the loaded messages' own timestamps, and the
  bundle's host projection `questionTurnTimes`, which folds every `turn/start`
  time into one `[{ turn, time }]` array. The projection is what lets turns
  outside the loaded window join their real day group, and it also feeds the
  calendar's dots, without paging history into the browser. A turn the
  projection does not cover yet falls back to an **Earlier turns** group.
- The host unit is a client-visible projection, so a value reaches the browser
  on the next `turn/start` (or the next history open) after it registers: a
  moment after enabling the bundle, refresh the page once to seed it
  immediately.
- Jumping needs the Chat view. With another conversation view active (for
  example Trajectory) the anchor row is not rendered; the panel then reports
  that the question is not on screen.
- Image-only and file-only questions have no text and are listed with a
  placeholder.
- The panel is a non-modal popover: Escape, an outside click, or a successful
  jump closes it. It writes no page state and stores nothing.

## Layout

| File | Role |
|---|---|
| `index.js` | Host half: registers the `questionTurnTimes` session projection. |
| `client.js` | Browser half: the header entry, the panel, filters, and the jump. |
| `cordis.patch.yml` | Inserts the plugin row. |
| `locale/en.json`, `locale/zh.json` | Bundle title, description, and detail document for Plugin Manager. |
| `docs/` | Detail document and its single feature image. |
| `icon.svg` | Bundle icon. |