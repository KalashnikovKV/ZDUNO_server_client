# ZDUNO — панель организатора (`ZDUNO_server_client`)

Здесь HR, тимлид или офис-менеджер компании:

- создаёт квиз с нуля или из шаблона;
- публикует его и получает код, ссылку и QR;
- следит за ответами в реальном времени;
- выгружает CSV;
- управляет командой.

Соседние репозитории:

- `../ZDUNO_server_admin` — API (Fastify + PostgreSQL), там же `docker-compose.yml` для всего продукта;
- `../ZDUNO_client` — приложение участника.

## Команды

```bash
npm run dev        # http://localhost:5174, /api проксируется на 127.0.0.1:3300 (или ZDUNO_API=…)
npm test           # vitest + Testing Library, API замокан в test/api-mock.ts
npm run lint && npm run typecheck && npm run format
npm run build      # tsc -b && vite build → dist/
npm run demo       # демо без сервера: http://localhost:5174/ZDUNO_server_client/
npm run build:demo # демо для GitHub Pages → dist-demo/
```

Перед тем как сказать «готово», прогоняй `npm run lint && npm run typecheck && npm test && npm run format`. Для изменений, которые видно на экране, ещё скилл `zduno-ui-review`.

API должен быть запущен отдельно (`npm run dev` в `../ZDUNO_server_admin`). Демо-организатор появляется после `npm run seed` там же. Весь продукт целиком описан в скиле `zduno-stack` того репозитория.

## Устройство

- `src/routes.tsx` — маршруты:
  - `/sign-in`, `/sign-up`, `/set-password` — вход;
  - внутри `RequireAuth` и `Shell`: `/quizzes`, `/quizzes/new`, `/quizzes/:id`, `/quizzes/:id/sheets/:attemptId` (лист участника с ключом), `/templates`, `/team`, `/activity` (журнал, только владелец), `/account`;
  - `/quizzes/:id/present` — экран для проектора.
- `src/api/` — `api.ts` (все эндпоинты RTK Query), `types.ts` (что присылает и принимает API), `errors.ts` (ошибка словами и кодом: `errorMessage`, `errorCode`, `notOwnerAnyMore`). Пути с id пиши через `` path`quizzes/${id}` ``: он кодирует каждое значение. Обёртка `baseQuery` сбрасывает `Me` на `401` (кроме `me`, `signIn`, `signUp`, `options`: там `401` — ответ для формы) и при `password_change_required`.
  - RTK Query сбрасывает теги и на ошибке. Сохранение и публикация черновика (`draftSaved`) сбрасывают сам квиз только при успехе: иначе после `409 quiz_locked` опубликованная версия заменила бы редактор вместе с сообщением.
  - Журнал — `build.infiniteQuery` `audit` (`GET /api/audit?before=…`, страницы по `next`), хук `useAuditInfiniteQuery`, перечитывается при каждом заходе.
  - CSV — мутация `downloadResults`, а не ссылка: на `429` (10 в минуту) панель пишет свой текст с этим лимитом. Остальные `429` — словами сервера (`errorMessage`): там сказано, сколько ждать, а это бывает и минута, и почти час. Файл отдаётся через `Blob`, BOM сохраняется.
  - `signOut` очищает кэш только при успехе: сессия живёт на сервере, поэтому без сети `Shell` оставляет человека на странице и пишет «You are still signed in on this device».
  - После `401` в кэше остаётся старый `Me`: «вошёл» — только `me && !error` (иначе `RequireAuth` и `SignInPage` гоняют друг друга по кругу). `RequireAuth` передаёт в `state` причину (`SignInState`), и страница входа объясняет, почему человек вышел.
- `src/components/Editor.tsx` — страница редактора: заголовок, кнопки, диалоги, `useBlocker` и `beforeunload` для несохранённых правок. Опубликованный квиз не редактируется: его можно закрыть или скопировать. Логика — в хуках, разметка — в частях, новое добавляй туда, а не в `Editor.tsx`:
  - `src/lib/draft.ts` — чистые функции: черновик (`Draft`), его вид для сервера (`snapshot`), что изменилось, `withPassMark()`;
  - `src/lib/draftEditor.ts` — `useDraftEditor()`: черновик в работе, сохранение (настройки одним `PATCH /api/quizzes/:id`, вопросы — `PUT …/questions`), публикация, ошибки сервера, версия коллеги (`412`), квиз, который тем временем опубликовали;
  - `src/lib/questionList.ts` — `useQuestionList()`: добавить, переставить, скопировать, удалить и вернуть вопрос, какой открыт и куда уходит фокус;
  - `src/lib/problemReveal.ts` — `useProblemReveal()`: показать недописанное и перейти к первому; `src/lib/templateSaver.ts` — `useTemplateSaver()`: «Save as template» здесь и в `Overview`;
  - `QuizSettings.tsx` (описание, время, проходной балл, оценки, ID), `EditorMessages.tsx` (всё, что сказать о сохранении), `QuestionNav.tsx` (список вопросов на широком экране), `QuestionEditor.tsx` (один вопрос).
  - When people see their marks — `quiz.feedback` (`instant`, `on_hand_in`, `after_close`), тексты и `answersCanLeak()` в `src/lib/feedback.ts`. Первый проходной балл при `instant`, который организатор не трогал, переключает на `after_close` (`withPassMark()`) и пишет об этом строкой `role="status"`. Пояснения честные: `on_hand_in` защищает ключ не полностью (итоги нескольких листов можно сравнить; повторные листы помечены у организатора), полностью — только `after_close`. Что видит участник (`marks`), решает только сервер.
  - Ask for an ID — `quiz.participantIdLabel` (null — не спрашиваем, иначе 1–40 символов, по умолчанию «Employee number»). Поле подписи — маленькая `<form>` с `useFormCheck()`; ошибка сервера `participantIdLabel` показывается под ним.
  - `quiz.templateUnchanged` (вопросы встроенного шаблона без правок) — предупреждение над вопросами и в диалоге публикации, пока вопросы не правили; публикацию не блокирует.
- `src/components/Overview.tsx` (код, ссылка, QR, когда видны оценки), `Results.tsx` (опрос раз в 5 с, итоги, CSV, диалог удаления листа, предупреждение `summary.full` о 5000 листах), `ResultsTable.tsx` (таблица листов), `HardestQuestions.tsx` (вопросы от трудных к лёгким), `AnswerTally.tsx` (что ответили на вопрос: варианты с ключом, сгруппированные текстовые ответы) — экран опубликованного квиза.
  - ID участника: колонка с подписью из ответа результатов (`results.quiz.participantIdLabel`, колонка с `lg`, до этого ID под именем), на `AttemptPage` — ID с подписью из `sheet.quiz.participantIdLabel`, лишнего запроса квиза нет. Повторный лист — `repeatSheet()` из `format.ts` по `sheetNumber`/`sheetsByThisPerson` сервера («2nd sheet of 3»). `PresentPage` ID не показывает.
  - `PresentPage` видит вся комната: пока участники ждут оценок (`scoresWait()` в `src/lib/feedback.ts`, то есть `after_close` и квиз не закрыт), вместо Top scores стоит «Scores appear here after the quiz closes.».
  - Страницы с id в адресе (`QuizPage`, `AttemptPage`, `PresentPage`) сначала проверяют его `isId()` из `src/lib/ids.ts` и без него ничего не запрашивают.
  - `CloseQuizDialog` с `marksOnClose` говорит, что закрытие покажет участникам оценки (`after_close`).
  - Таблица результатов помещается от 320 px без прокрутки вбок: колонки по ширине — Time с `sm`, Sheet с `md`, Answers и ID с `lg`; до своей колонки статус, время и ID стоят под именем, а предел ширины имени растёт (12/14/16rem). Remove ниже 40rem — кнопка под именем, а не колонка; выбор через `useMediaQuery`, чтобы в строке была одна кнопка, а не скрытый CSS-дубль (в jsdom `matchMedia` нет — тесты видят широкую раскладку, телефон подменяют сами).
- Цвет компании (`company.theme`: `form`, `ink`, `plum`, `slate`, `teal`) ставит `RequireAuth` через `useDocumentTheme()` из `src/lib/theme.ts`: `<html data-theme>` на всех страницах после входа и на экране проектора; для `form`, после выхода и при размонтировании атрибута нет. Владелец выбирает цвет в Account (`components/SheetColour.tsx`): выбор сразу виден через `usePreviewTheme()` (контекст `ThemePreview`), Save шлёт `PATCH /api/company { theme }` (`useUpdateCompanyMutation`). Образец цвета — элемент `.proof` с `data-theme`, без inline-стилей.
- Светлая/тёмная тема — настройка устройства: `src/lib/mode.ts`, ключ `localStorage` `zduno.mode` (не токен; ошибки хранилища глотаем), `<html data-mode="light|dark">`, для System атрибута нет. Ставится в `main.tsx` до первого рендера, меняется в Account → Appearance. QR (`src/ui/QrCode.tsx`) всегда с фиксированными светлым фоном и тёмными модулями.
- Мобильная вёрстка: нижняя полоса Save/Publish в редакторе не прилипает при фокусе в поле и при высоте экрана до 500 px; мелкие цели на сенсорных экранах растут через вариант `pointer-coarse:` (на десктопе плотность прежняя).
- `src/lib/navigation.ts` — `safeNext()`: после входа переходим только на внутренний путь (защита от open redirect).
- `src/lib/formCheck.ts` — `useFormCheck()`: формы с `noValidate`, ошибки под полем своими словами (`problemOf()`, в том числе для `type="number"` с `min`/`max`), фокус на первое поле с ошибкой. Новые формы делай так же, см. раздел «Поля и ошибки» в `DESIGN.md`.
- `src/pages/ActivityPage.tsx` + `src/lib/activity.ts` — журнал для владельца: по дням, фраза на каждое `action` контракта (`eventInWords()`: свои действия — «You», удалённый аккаунт — имя-снимок с `actor.id = null`, `sheet.remove` называет квиз из `details.quizTitle`, неизвестное действие — нейтральная фраза). `next` уходит в `before` как пришёл (микросекунды), без пересоздания через `Date`, «Load older» переводит фокус на первую подгруженную запись. Пункт Activity в `Shell` только у владельца; редактор по прямой ссылке видит объяснение, запрос не уходит; `403 forbidden` перечитывает `Me`. Меню — сбоку от 64 rem, на телефоне сверху; пять пунктов помещаются и на 320 px: шрифт и отступы вкладок уменьшаются по ширине.
- Team: смена роли, сброс пароля и удаление идут через один диалог `components/MemberDialog.tsx` — до подтверждения ничего не отправляется, ошибка остаётся в диалоге. У другого владельца нет кнопки Reset password, вместо неё пояснение; `403 owner_reset_forbidden` (`ownerResetRefused()` в `errors.ts`) — свой текст с именем, список команды перечитывается.
- `src/lib/ownerRefusal.ts` — `useOwnerRefusal()` для действий владельца (Team, Account → Company): на `403 forbidden` перечитывает `Me` и `Team` и держит объяснение на уровне страницы, потому что форма, отправившая запрос, исчезает вместе с ролью.
- Account: страница только собирает части из `src/components/` — `PasswordForm`, `OtherDevices`, `Appearance`, `CompanySettings` (название, внутри `SheetColour` и `KeepSheets`).
- Account → Company → Answer sheets (`KeepSheets.tsx`): срок хранения листов `company.retentionDays` (`PATCH /api/company { retentionDays }`, 30–3650). Тексты о том, что и когда удаляется, взяты из `purgeExpired`/`scheduleRetentionSweep` в API; поменяется там — поправь здесь. Сокращение срока — через `ConfirmDialog`.
- `src/lib/ranking.ts` — места среди сдавших для экрана проектора и порядок трудных вопросов; `src/lib/download.ts` — `saveFile()` для CSV; `src/lib/fullscreen.ts`, `src/lib/media.ts` — полный экран и медиазапросы.
- `src/ui/` — общие компоненты; ошибка запроса на странице — всегда `ErrorNotice`; `ConfirmDialog` (нативный `<dialog>`, заголовок через `useId`, пока идёт запрос — не закрывается) общий с приложением участника; `ChoiceBubbles` (с `hint` у вариантов — столбиком, подсказка через `aria-describedby`), `OptionBubble` (кружок варианта с буквой: ключ, лист участника, разбивка ответов; буква — `optionLetter()` из `format.ts`), `PasswordInput` (кнопка Show), `QrCode` (SVG без canvas), `StatusDot`, `Dot`, `Figures`, `CopyButton` есть только здесь.
- `demo/` — демо для GitHub Pages (https://kalashnikovkv.github.io/ZDUNO_server_client/): `vite --mode demo` берёт вход `demo/main.tsx` вместо `src/main.tsx`. Экраны и запросы те же, но `window.fetch` отвечает `demo/server.ts` — замена `/api/*` в самой странице. Состояние в `localStorage` (`zduno.demo.panel.1`), общее для вкладок: экран проектора открывается в новой; через сутки или по «Start over» всё начинается заново.
  - `company.ts` — выдуманная компания, квизы, шаблоны и журнал; `people.ts` — участники: их листы написаны заранее с будущим временем, поэтому живой квиз наполняется на глазах; `results.ts` — результаты и CSV; `DemoFrame.tsx` — плашка над страницами.
  - Код `CAFE24` и вопросы этого квиза те же, что в `../ZDUNO_client/demo/quizzes.ts`: ссылка и QR ведут в демо участника. Меняй в обоих местах. Другие коды там не открываются, об этом говорит плашка.
  - Поменялся формат или слова API — поправь и `demo/server.ts`. Выкладывает job `pages` в CI: только из `main`, после тестов и образа. Pages не шлёт наших заголовков и не знает маршрутов, поэтому CSP лежит в `<meta>`, а `404.html` — копия `index.html` (плагин `demoSite` в `vite.config.ts`).
- `nginx/`, `Dockerfile` — production-сборка: статика плюс прокси `/api/` на контейнер `api`, строгий CSP. Базовые образы (`node`, `nginx-unprivileged`, синтаксис Dockerfile) закреплены по digest мультиархитектурного индекса; как обновить — в комментарии в начале `Dockerfile`, менять вместе с другим фронтендом и API.

## Правила

- **`src/` не импортирует `demo/`.** Там выдуманная компания с ключами ответов, и репозиторий публичный. Вопросы настоящих квизов и встроенных шаблонов API туда не копируй. Первое проверяет `test/demo.test.ts`.
- **Доступ решает сервер.** Скрытая кнопка — это удобство, а не защита. Права владельца (команда, сброс паролей, название компании) проверяет API. Не дублируй проверки так, чтобы UI и API могли разойтись.
- **Сессия — только cookie `zd_session`** (`HttpOnly`, ставит API). Токены в `localStorage`/`sessionStorage` не храним, заголовок `Authorization` не добавляем.
- **Только один origin.** Запросы идут на относительный `/api/` с `credentials: 'same-origin'`. Абсолютные адреса API сломают CSP (`connect-src 'self'`) и проверку Origin на сервере.
- **CSP без `unsafe-inline`.** Не добавляй `<script>`/`<style>` в `index.html`, inline-обработчики, сторонние CDN и внешние картинки. QR рисуется SVG-элементами React.
- **Общие файлы одинаковые в двух фронтендах:**
  - `src/styles/zduno.css`;
  - `src/ui/Logo.tsx`, `Mark.tsx`, `CodeBoxes.tsx`, `Field.tsx`, `ConfirmDialog.tsx`;
  - `src/lib/code.ts`, `src/lib/title.ts`, `src/components/FocusOnNavigate.tsx`;
  - `DESIGN.md`, `docs/contrast.mjs`, `nginx/security-headers.conf`, `eslint.config.js`;
  - `.claude/skills/zduno-ui-review/`.

  Поменял здесь — перенеси в `../ZDUNO_client` и проверь `diff`.

- **Дизайн — по `DESIGN.md`.** Один мотив — закрашенный кружок; цвет компании — фон, а не цвет текста; зелёный и красный — только решение сервера и ошибки. В редакторе закрашенный кружок — правильный ответ («ключ»). Регистр предложением, без прописных подписей и «→». Скилл `frontend-design` — для новых экранов, но решения из `DESIGN.md` важнее.
- **Таблицы** — `<table>` с `<tr class="table-head">` и `.band-rows`. Обёртки сеток — `grid-cols-[minmax(0,1fr)]`, иначе таблица распирает экран на телефоне.
- **Тексты интерфейса — по-английски**, предложением, глаголом: «Publish and get the code», «Download CSV».
- Пушить, деплоить и коммитить — только по явной просьбе владельца. Зависимости — с точной версией (`npm install -E`), затем `npm audit`.
