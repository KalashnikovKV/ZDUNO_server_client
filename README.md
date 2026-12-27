<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.png">
  <img src="docs/logo.png" alt="ZDUNO" width="220">
</picture>

### Панель организатора

Собрать квиз из шаблона за минуту, показать код на экране<br>
и смотреть, как приходят ответы.

**[Открыть демо](https://kalashnikovkv.github.io/ZDUNO_server_client/)** · выдуманная компания с готовыми квизами, без сервера и входа

[![CI](https://github.com/KalashnikovKV/ZDUNO_server_client/actions/workflows/ci.yml/badge.svg)](https://github.com/KalashnikovKV/ZDUNO_server_client/actions/workflows/ci.yml)
![React 19](https://img.shields.io/badge/React-19-1F2742?logo=react&logoColor=white)
![RTK Query](https://img.shields.io/badge/RTK_Query-2.17-1F2742?logo=redux&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-1F2742?logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind-4-1F2742?logo=tailwindcss&logoColor=white)
![Tests](https://img.shields.io/badge/tests-163_passing-0B7A53)
![npm audit](https://img.shields.io/badge/npm_audit-0_vulnerabilities-0B7A53)

[Возможности](#возможности) · [Запуск](#запуск) · [Дизайн](#дизайн) · [Безопасность](#безопасность) · [Разработка](#разработка)

</div>

<p align="center">
  <img src="docs/hero.png" alt="Страница идущего квиза с кодом и таблицей результатов, поверх неё экран для проектора" width="900">
</p>

ZDUNO — квизы и проверочные тесты для компаний: вводный тест новичка, техника безопасности, пятничная викторина. Эта панель — рабочее место того, кто квиз проводит: HR, тимлида, офис-менеджера.

| Репозиторий                                                                 | Роль                                                          |
| --------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **`ZDUNO_server_client`**, вы здесь                                         | панель организатора                                           |
| [`ZDUNO_client`](https://github.com/KalashnikovKV/ZDUNO_client)             | приложение участника                                          |
| [`ZDUNO_server_admin`](https://github.com/KalashnikovKV/ZDUNO_server_admin) | сервер и база, там же `docker-compose.yml` для всего продукта |

## Возможности

### Собрать

Квиз с нуля или из шаблона: безопасность, пожарная безопасность, GDPR, пятничная викторина. Закрашенный кружок — правильный ответ, справа сразу видно, что получит участник. Удалённый вопрос возвращает Undo, а двое редакторов не затрут правки друг друга.

<p align="center"><img src="docs/panel-editor.png" alt="Редактор: список вопросов, варианты с закрашенным правильным ответом и вид на телефоне" width="820"></p>

### Провести

«Publish and get the code» выдаёт код, ссылку и QR. Экран для проектора показывает их крупно вместе с тем, сколько человек уже сдали, и тройкой лучших. Таблица результатов обновляется каждые 5 секунд.

### Разобрать

Вопросы идут от трудных к лёгким, и по каждому видно, что люди отвечали. Имя в таблице открывает лист человека рядом с ключом: удобно, когда спрашивают, почему ответ не засчитан. Есть выгрузка CSV для Excel и Google Sheets.

<table>
  <tr>
    <td width="50%"><img src="docs/panel-questions.png" alt="Вопросы от трудных к лёгким, у первого раскрыто, сколько человек выбрали каждый вариант"></td>
    <td width="50%"><img src="docs/panel-sheet.png" alt="Лист одного участника: его ответы, правильные варианты и оценка за каждый вопрос"></td>
  </tr>
  <tr>
    <td align="center"><sub>Что объяснить ещё раз</sub></td>
    <td align="center"><sub>Лист одного человека рядом с ключом</sub></td>
  </tr>
</table>

### Настроить под компанию

Владелец выбирает один из пяти цветов, и его сразу видят участники на телефонах и вся команда. Он же приглашает коллег, решает, сколько дней хранить листы, и видит журнал действий.

<p align="center"><img src="docs/company-colors.png" alt="Обложка квиза в пяти цветах: жёлтый, голубой, сиреневый, мятный, серый" width="820"></p>

Светлую или тёмную тему каждый выбирает для своего устройства:

<p align="center"><img src="docs/panel-dark.png" alt="Страница идущего квиза в тёмной теме" width="820"></p>

Полный список возможностей и правил — в [`docs/features.md`](docs/features.md).

## Запуск

Проще всего поднять весь продукт из соседнего репозитория [`ZDUNO_server_admin`](https://github.com/KalashnikovKV/ZDUNO_server_admin#запуск):

```bash
docker compose --profile full up -d --build --wait   # панель → http://localhost:8090
npm ci && cp .env.example .env && npm run seed       # демо-компания, пароль печатается один раз
```

Для разработки запустите там API, а здесь:

```bash
npm ci
npm run dev          # http://localhost:5174, /api проксируется на 127.0.0.1:3300
```

Другой адрес API: `ZDUNO_API=http://127.0.0.1:4000 npm run dev`.

## Дизайн

Один мотив на всю систему — закрашенный кружок. Организатор закрашивает правильный ответ, участник потом закрашивает свой, а в результатах закрашенный кружок значит «верно».

- Панель белая, с тёмным меню сбоку. На телефоне меню переезжает наверх.
- Цвет компании отмечает то, что идёт сейчас, и заполняет экран проектора и телефоны участников.
- Зелёный и красный — только решение сервера и ошибки.

Цвета, шрифты, классы и список того, чего не делаем, — в [`DESIGN.md`](DESIGN.md). Файлы дизайн-системы общие с приложением участника.

## Безопасность

- **Права проверяет сервер.** Скрытая кнопка — удобство, а не защита. Чужой квиз по прямой ссылке вернёт `404`.
- **Сессия только в cookie** `HttpOnly`, `SameSite=Strict`: JavaScript её не видит, токенов в `localStorage` нет.
- **Строгий CSP:** `default-src 'self'`, без `unsafe-inline`, внешних шрифтов и CDN. QR рисуется SVG прямо в React.
- **После входа — только внутренние адреса:** `safeNext()` не даёт увести на чужой сайт.
- **Образ без root** (`nginx-unprivileged`), без source maps.

## Разработка

| Команда                              | Что делает                                                     |
| ------------------------------------ | -------------------------------------------------------------- |
| `npm test`                           | 163 теста: вход, редактор, результаты, команда                 |
| `npm run lint` · `npm run typecheck` | ESLint, TypeScript                                             |
| `npm run format`                     | проверка Prettier                                              |
| `npm run build`                      | сборка в `dist/`                                               |
| `npm run demo`                       | демо без сервера: <http://localhost:5174/ZDUNO_server_client/> |
| `npm run build:demo`                 | сборка демо в `dist-demo/`                                     |

<details>
<summary><b>Структура кода</b></summary>

```text
src/
├── pages/        вход, список квизов, квиз, проектор, лист участника, шаблоны, команда, журнал, аккаунт
├── components/   Editor — редактор, его части: QuizSettings, QuestionNav, QuestionEditor, EditorMessages
│                 Overview, Results, ResultsTable, HardestQuestions — опубликованный квиз
│                 MemberDialog, CompanySettings — команда и компания; Shell, RequireAuth — каркас
├── lib/          draft.ts, draftEditor.ts — черновик: правки, сохранение, публикация
│                 questionList.ts, problemReveal.ts — порядок вопросов и показ недописанного
│                 formCheck (ошибки под полем), navigation (safeNext), theme, mode, activity, ranking
├── api/          api.ts — все эндпоинты RTK Query, types.ts — форматы, errors.ts — ошибки словами
├── ui/           Logo, Mark, CodeBoxes, Field, ConfirmDialog — общие с приложением участника;
│                 ErrorNotice, OptionBubble, ChoiceBubbles, QrCode, Figures — только здесь
└── styles/       zduno.css — токены и классы дизайн-системы; panel, present, print
demo/             демо для GitHub Pages: свой вход, замена сервера в странице, выдуманная компания
nginx/            конфиг и заголовки безопасности для образа
test/             panel.test.tsx — сценарии, figures, title, units; api-mock.ts — тексты API
```

</details>

**Claude Code:** правила проекта в `CLAUDE.md`, скиллы `zduno-ui-review` (проверка экрана в браузере) и `frontend-design` (официальный скилл Anthropic из [anthropics/skills](https://github.com/anthropics/skills), Apache 2.0) — в `.claude/skills/`.
