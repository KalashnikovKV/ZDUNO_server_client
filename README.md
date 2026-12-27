<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.png">
  <img src="docs/logo.png" alt="ZDUNO" width="220">
</picture>

### Organizer panel

Build a quiz from a template in a minute, show the code on the screen<br>
and watch the answers come in.

**[Open the demo](https://kalashnikovkv.github.io/ZDUNO_server_client/)** · a made-up company with ready quizzes, no server and no sign-in

[![CI](https://github.com/KalashnikovKV/ZDUNO_server_client/actions/workflows/ci.yml/badge.svg)](https://github.com/KalashnikovKV/ZDUNO_server_client/actions/workflows/ci.yml)
![React 19](https://img.shields.io/badge/React-19-1F2742?logo=react&logoColor=white)
![RTK Query](https://img.shields.io/badge/RTK_Query-2.17-1F2742?logo=redux&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-1F2742?logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind-4-1F2742?logo=tailwindcss&logoColor=white)
![Tests](https://img.shields.io/badge/tests-163_passing-0B7A53)
![npm audit](https://img.shields.io/badge/npm_audit-0_vulnerabilities-0B7A53)

[Features](#features) · [Getting started](#getting-started) · [Design](#design) · [Security](#security) · [Development](#development)

</div>

<p align="center">
  <img src="docs/hero.png" alt="The page of a live quiz with its code and results table, with the presenter screen on top" width="900">
</p>

ZDUNO is quizzes and knowledge checks for companies: onboarding, workplace safety, a Friday trivia round. This panel is the workplace of whoever runs the quiz: HR, a team lead, an office manager.

| Repository                                                                  | Role                                                                     |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **`ZDUNO_server_client`**, you are here                                     | organizer panel                                                          |
| [`ZDUNO_client`](https://github.com/KalashnikovKV/ZDUNO_client)             | participant app                                                          |
| [`ZDUNO_server_admin`](https://github.com/KalashnikovKV/ZDUNO_server_admin) | server and database, with the `docker-compose.yml` for the whole product |

## Features

### Build

A quiz from scratch or from a template: workplace safety, fire safety, GDPR, Friday trivia. A filled circle is the correct answer, and the phone preview on the right shows what the participant will get. Undo brings back a deleted question, and two editors cannot overwrite each other's changes.

<p align="center"><img src="docs/panel-editor.png" alt="The editor: a list of questions, options with the correct answer filled in, and a phone preview" width="820"></p>

### Run

"Publish and get the code" gives a code, a link and a QR code. The presenter screen shows them in large type, together with how many people have handed in and the top three. The results table updates every 5 seconds.

### Review

Questions go from the hardest to the easiest, and each one shows what people answered. A name in the table opens that person's sheet next to the key, which helps when someone asks why an answer was not accepted. There is a CSV export for Excel and Google Sheets.

<table>
  <tr>
    <td width="50%"><img src="docs/panel-questions.png" alt="Questions from the hardest to the easiest; the first one is open and shows how many people chose each option"></td>
    <td width="50%"><img src="docs/panel-sheet.png" alt="The sheet of one participant: their answers, the correct options and the mark for every question"></td>
  </tr>
  <tr>
    <td align="center"><sub>What to explain again</sub></td>
    <td align="center"><sub>One person's sheet next to the key</sub></td>
  </tr>
</table>

### Make it the company's own

The owner picks one of five colours, and participants on their phones and the whole team see it at once. The owner also invites colleagues, decides how many days answer sheets are kept, and sees the activity log.

<p align="center"><img src="docs/company-colors.png" alt="The cover of a quiz in five colours: yellow, sky, lilac, mint, grey" width="820"></p>

Everyone chooses the light or the dark theme for their own device:

<p align="center"><img src="docs/panel-dark.png" alt="The page of a live quiz in the dark theme" width="820"></p>

The full list of features and rules is in [`docs/features.md`](docs/features.md).

## Getting started

The easiest way is to start the whole product from the neighbouring repository [`ZDUNO_server_admin`](https://github.com/KalashnikovKV/ZDUNO_server_admin#getting-started):

```bash
docker compose --profile full up -d --build --wait   # panel → http://localhost:8090
npm ci && cp .env.example .env && npm run seed       # demo company, the password is printed once
```

For development, start the API there, and here run:

```bash
npm ci
npm run dev          # http://localhost:5174, /api is proxied to 127.0.0.1:3300
```

For another API address: `ZDUNO_API=http://127.0.0.1:4000 npm run dev`.

## Design

One motif for the whole system: a filled circle. The organizer fills in the correct answer, then the participant fills in theirs, and in the results a filled circle means "correct".

- The panel is white with a dark menu at the side. On a phone the menu moves to the top.
- The company colour marks what is live now, and fills the presenter screen and the participants' phones.
- Green and red are only for the server's decision and for errors.

Colours, typefaces, classes and the list of things we do not do are in [`DESIGN.md`](DESIGN.md). The files of the design system are shared with the participant app.

## Security

- **The server checks permissions.** A hidden button is a convenience, not protection. Another company's quiz opened by a direct link returns `404`.
- **The session is only a cookie**, `HttpOnly` and `SameSite=Strict`: JavaScript cannot see it, and there are no tokens in `localStorage`.
- **A strict CSP:** `default-src 'self'`, no `unsafe-inline`, no external fonts or CDNs. The QR code is drawn as SVG right in React.
- **Only internal addresses after signing in:** `safeNext()` does not let anyone be led to another site.
- **An image without root** (`nginx-unprivileged`) and without source maps.

## Development

| Command                              | What it does                                                        |
| ------------------------------------ | ------------------------------------------------------------------- |
| `npm test`                           | 163 tests: sign-in, editor, results, team, demo                     |
| `npm run lint` · `npm run typecheck` | ESLint, TypeScript                                                  |
| `npm run format`                     | Prettier check                                                      |
| `npm run build`                      | build into `dist/`                                                  |
| `npm run demo`                       | demo without a server: <http://localhost:5174/ZDUNO_server_client/> |
| `npm run build:demo`                 | build of the demo into `dist-demo/`                                 |

<details>
<summary><b>Code structure</b></summary>

```text
src/
├── pages/        sign-in, quiz list, quiz, presenter, participant's sheet, templates, team, activity, account
├── components/   Editor — the editor, its parts: QuizSettings, QuestionNav, QuestionEditor, EditorMessages
│                 Overview, Results, ResultsTable, HardestQuestions — a published quiz
│                 MemberDialog, CompanySettings — team and company; Shell, RequireAuth — the frame
├── lib/          draft.ts, draftEditor.ts — the draft: changes, saving, publishing
│                 questionList.ts, problemReveal.ts — order of questions, showing what is unfinished
│                 formCheck (errors under a field), navigation (safeNext), theme, mode, activity, ranking
├── api/          api.ts — all RTK Query endpoints, types.ts — formats, errors.ts — errors in words
├── ui/           Logo, Mark, CodeBoxes, Field, ConfirmDialog — shared with the participant app;
│                 ErrorNotice, OptionBubble, ChoiceBubbles, QrCode, Figures — only here
└── styles/       zduno.css — tokens and classes of the design system; panel, present, print
demo/             demo for GitHub Pages: its own entry, a stand-in for the server, a made-up company
nginx/            config and security headers for the image
test/             panel.test.tsx — scenarios, demo, figures, title, units; api-mock.ts — the API's words
```

</details>
