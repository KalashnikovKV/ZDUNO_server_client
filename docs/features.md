# Panel features

The full list of what the panel can do and by which rules.

- [Quizzes and the editor](#quizzes-and-the-editor)
- [Running a quiz and results](#running-a-quiz-and-results)
- [Team and account](#team-and-account)
- [nginx](#nginx)

## Quizzes and the editor

- A list with a filter (all, live, drafts, closed) and a search by title or code; the number of questions and participants. The filter and the search are kept in the address, so the list is the same after coming back from a quiz.
- A new quiz from scratch or from a template. Built-in templates: workplace safety, fire safety, GDPR, Friday trivia. A company can save its own; if that fails, the panel says why.
- The editor:
  - three kinds of questions: one answer, several answers, a short text with accepted variants;
  - points, a time limit and a description for participants;
  - a pass mark for knowledge checks: 50–100% or none; the editor says at once how many points that is. The built-in templates on workplace safety, fire safety and GDPR come with a pass mark of 80%;
  - when participants see their marks (When people see their marks): after every answer, only the score on handing in, or everything after the quiz closes. With marks after every answer and a pass mark, the answers can be found out by starting the sheet again. So the first pass mark switches the quiz to "everything after closing" by itself (if the organizer has not touched this choice yet) and says so, and the publish dialog warns if instant marks were kept. The explanations are honest: "the score on handing in" does not hide the key completely (the totals of several sheets can be compared, although repeated sheets are marked in the results); only "everything after closing" does;
  - besides the name, a quiz can ask for an ID (Ask for an ID as well as the name) under its own label, for example Employee number: namesakes do not get mixed up, and the results match the company's records;
  - moving, copying and deleting questions; a deleted question can be brought back with Undo, and keyboard focus stays with the question being worked on.
- The correct answer is marked with a filled circle: this is the key of the quiz. On a wide screen one question is open, with the list of all of them on the left and what the participant will see on the right. The server's errors appear at the question they are about and stay with it even if the questions are moved.
- A quiz from a built-in template without changes: the draft and the publish dialog warn that the answers to these questions are public. It can still be published.
- If a quiz cannot be published yet, the panel says how many questions are unfinished, and "Show me" scrolls to the first one.
- On a phone the Save draft and Publish buttons stick to the bottom of the sheet and are always at hand. While the keyboard is open (the cursor is in a field) and on a low screen in landscape, the bar does not stick, so that it does not cover the field. An empty draft has a hint next to them: "Add a question to publish.".
- Unsaved changes are not lost: the panel asks before leaving the page, and closing the tab brings a warning.
- When two people edit one draft, nobody overwrites the other: if a colleague saved first, the panel does not write over their version and offers to load it. The same goes for publishing: only the version you see is published.

## Running a quiz and results

- "Publish and get the code": the quiz gets a six-character code, a link and a QR code.
- The presenter screen: a large code, a QR code, how many people have joined and the top three among those who handed in (places are counted only among them). If participants see marks only after closing, there is no top three here before closing either: the whole room sees this screen. There is a Full screen button; if the quiz is closed in another tab, the code disappears from the screen by itself.
- Results update every 5 seconds:
  - place, score, time;
  - a column for every question (correct, wrong, no answer) with the hardest one highlighted; a row of circles if there are more than 12 questions;
  - the state of a sheet: answering, handed in, time ran out, or stopped when the quiz was closed.
  - The table fits without scrolling sideways from 320 px: columns appear as the screen gets wider. A phone keeps the place, the name and the score, with the state, the time, the ID and the Remove button in small type under the name; the state stays under the name up to 768 px, and answers appear from 1152 px.
- "Hardest questions first": the share of correct answers for every question, from the hardest to the easiest, shows what to explain again. A question opens up: how many people chose each option, and for typed answers what exactly they wrote and whether it was accepted. This reveals both a common mistake and a correct variant missing from the key.
- A name in the table opens the participant's sheet: their filled circles or the typed answer, the correct option next to it labelled "correct answer", and the mark for every question. This helps when a colleague asks why an answer was not accepted.
- CSV export for Excel and Google Sheets: next to the "correct" or "wrong" mark there is the answer itself, and the Ended column says how the sheet ended. The server gives out a CSV at most 10 times a minute per person; if the limit is used up, the panel says so and suggests waiting a minute. Elsewhere a `429` shows the server's words: how long to wait, a minute or almost an hour.
- If a colleague has published the draft in the meantime, the editor does not disappear: it says so and opens the published quiz with a button, and the unsaved text stays on the screen.
- Every sheet shows whether the person handed it in, time ran out, or closing the quiz stopped it.
- If a quiz asks for an ID, the results have a column with its label (on a phone the ID stands under the name), and the participant's sheet shows the ID too. The presenter screen does not show it.
- A repeated sheet of the same person (by ID, or by name if there is none) is marked: "2nd sheet of 3".
- The page of a published quiz says when participants see their marks; if that is after closing, the close dialog says so as well.
- If a quiz has a pass mark, the results show how many people passed, every sheet says "passed" or "not passed", and the CSV has a Passed column.
- The owner can remove a single sheet from the results, for example their own trial run.
- A quiz can be closed, copied into a new draft, saved as a template or deleted.
- Limits: 500 quizzes and 200 own templates per company, 5000 sheets per quiz. Beyond that the server refuses and the panel says why; it warns about a full quiz above the results.

## Team and account

- Signing up a company. The first user becomes the owner.
- The owner:
  - adds colleagues with the Owner or Editor role;
  - gives out a temporary password: it is shown once and works for 7 days;
  - changes roles, resets the passwords of editors and removes colleagues. The panel asks before each of the three and says what happens at once (signed out everywhere, new permissions).
  - cannot reset the password of another owner: that owner changes it in Account (the server answers `403 owner_reset_forbidden`; the panel explains this and does not show the button);
  - sees the Activity log: who added or removed a colleague, changed a role, reset a password, changed the name, the colour or the retention period (from what to what), published, closed or deleted a quiz, removed a sheet, downloaded a CSV, signed out on other devices. New entries are at the top, older ones come with the Load older button; an editor does not see this menu item;
  - changes the company name, which participants see above every quiz;
  - picks the company colour (Company colour): Yellow, Sky, Lilac, Grey or Mint. The choice is visible on the page at once, and after Save the whole team and participants see it. An editor sees the colour but cannot change it;
  - sets how long answer sheets are kept (Answer sheets, 30–3650 days, 365 by default): once a quiz has been closed for longer than that, the server deletes its sheets (names, answers, scores, times) in a clean-up that runs every 6 hours; the quiz itself stays. The period also applies to quizzes closed earlier, so the panel asks separately before shortening it. An editor sees the period but cannot change it.
- If an owner has been made an editor in the meantime, the server refuses their action (`403`), and the panel reads the profile again, removes the owner's buttons and explains why.
- Someone who signs in with a temporary password must set their own first. A temporary password works for 7 days.
- If the session ends while the panel is open (a long pause, a password reset, signing out on other devices, an expired temporary password), the panel leads to sign-in once, explains the reason, and returns to the same page afterwards.
- If signing out fails (no network), the panel stays on the page and says that the session is still open.
- Account shows how many other devices are signed in and has a "Sign out other devices" button. Changing the password also signs out other devices.
- Appearance in Account: System, Light or Dark. This is a setting of the device, not of the account: it is kept in `localStorage` (`zduno.mode`), and System follows the device setting. In the dark theme the QR code stays dark on a light background, because phone cameras cannot read an inverted code.
- On a phone the header fits even at 320 px: the company name and the organizer's name are on a separate line under the logo and are not cut off, and small targets (circles of the key, the filter, links in tables, "What people answered") grow to 44 px on touch screens.
- Forms explain errors in their own words under the field ("Fill this in.", "Enter an email like name@company.com.") rather than with the browser's pop-up hints. A password can be shown with the Show button.

## nginx

- CSP `default-src 'self'` without `unsafe-inline`, `frame-ancestors 'none'`. The company colour is a `data-theme` attribute and ready blocks in `zduno.css`; there are no inline styles.
- Source maps are for local debugging only: the bundle does not refer to them and the Docker image removes them.
- The build is served with gzip. API responses are not compressed: they contain tokens next to text typed by a person (protection against BREACH).
- The API refuses a foreign origin even with a valid cookie.
- `index.html` is not cached; files with a hash in their name are cached for a year.
- **Behind a TLS terminator or a load balancer**, uncomment the `set_real_ip_from` / `real_ip_header` block in `nginx/default.conf` and give the CIDR of the proxy. Otherwise all clients share one request limit.
