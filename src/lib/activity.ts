import type { AuditEvent, Theme } from '../api/api';
import { THEMES } from './theme';

/** One entry of the activity log in words: who, then what they did; changes for company settings. */
export interface EventInWords {
  actor: string;
  /** The rest of the sentence after the actor's name, ending with a full stop. */
  what: string;
  /** company.update with several fields: one line per field, "Name: from “A” to “B”". */
  changes: string[];
}

interface Change {
  from: unknown;
  to: unknown;
}

const isChange = (value: unknown): value is Change =>
  typeof value === 'object' && value !== null && 'from' in value && 'to' in value;

const ROLE: Readonly<Record<string, string>> = { owner: 'owner', editor: 'editor' };
const roleName = (value: unknown) => ROLE[String(value)] ?? String(value);

const themeName = (value: unknown) =>
  THEMES.find((theme) => theme.value === (value as Theme))?.label ?? String(value);

const days = (value: unknown) => `${String(value)} ${value === 1 ? 'day' : 'days'}`;

/** The company settings the log records, in the order the Account page shows them. */
const COMPANY_FIELDS: readonly {
  key: string;
  label: string;
  value: (value: unknown) => string;
  sentence: (change: Change) => string;
}[] = [
  {
    key: 'name',
    label: 'Name',
    value: (value) => `“${String(value)}”`,
    sentence: ({ from, to }) => `renamed the company from “${String(from)}” to “${String(to)}”.`,
  },
  {
    key: 'theme',
    label: 'Company colour',
    value: themeName,
    sentence: ({ from, to }) => `changed the company colour from ${themeName(from)} to ${themeName(to)}.`,
  },
  {
    key: 'retentionDays',
    label: 'Answer sheets kept',
    value: days,
    sentence: ({ from, to }) => `changed how long answer sheets are kept from ${days(from)} to ${days(to)}.`,
  },
];

/**
 * The log entry as a sentence. `meId` turns the signed-in owner into "You" and "your", so their own
 * actions read naturally. Names are the server's snapshot: a teammate who left keeps their name.
 */
export function eventInWords(event: AuditEvent, meId?: string): EventInWords {
  const self = event.actor.id !== null && event.actor.id === meId;
  const actor = self ? 'You' : event.actor.name;
  const targetIsMe = event.target?.id != null && event.target.id === meId;
  const label = event.target?.label ?? null;
  // A teammate: "Ed" / "Ed’s", or "you" / "your" when the owner reads about themselves.
  const who = targetIsMe ? 'you' : (label ?? 'a teammate');
  const whose = targetIsMe ? 'your' : label ? `${label}’s` : 'a teammate’s';
  const quiz = label ? `“${label}”` : 'a quiz';
  const done = (what: string, changes: string[] = []) => ({ actor, what, changes });

  switch (event.action) {
    case 'team.add':
      return done(`added ${who} to the team.`);
    case 'team.remove':
      return done(`removed ${who} from the team.`);
    case 'team.role': {
      const role = event.details;
      return isChange(role)
        ? done(`changed ${whose} role from ${roleName(role.from)} to ${roleName(role.to)}.`)
        : done(`changed ${whose} role.`);
    }
    case 'team.reset_password':
      return done(`reset ${whose} password.`);
    case 'company.update': {
      const changed = COMPANY_FIELDS.flatMap((field) => {
        const change = event.details[field.key];
        return isChange(change) ? [{ field, change }] : [];
      });
      if (changed.length === 1) return done(changed[0]!.field.sentence(changed[0]!.change));
      return done(
        'changed the company settings.',
        changed.map(
          ({ field, change }) =>
            `${field.label}: from ${field.value(change.from)} to ${field.value(change.to)}.`,
        ),
      );
    }
    case 'quiz.publish':
      return done(`published ${quiz}.`);
    case 'quiz.close':
      return done(`closed ${quiz}.`);
    case 'quiz.delete':
      return done(`deleted ${quiz} with its results.`);
    case 'template.delete':
      return done(label ? `deleted the template “${label}”.` : 'deleted a template.');
    case 'sheet.remove': {
      // The quiz is named in the details: the sheet itself is gone.
      const from =
        typeof event.details.quizTitle === 'string' ? `“${event.details.quizTitle}”` : 'the results';
      return done(
        label ? `removed ${label}’s answer sheet from ${from}.` : `removed an answer sheet from ${from}.`,
      );
    }
    case 'results.csv':
      return done(label ? `downloaded the results of ${quiz} as CSV.` : 'downloaded results as CSV.');
    case 'sessions.sign_out_others':
      return done(`signed out ${self ? 'your' : 'their'} other devices.`);
    default:
      return done(`did something this panel cannot describe yet (${event.action}).`);
  }
}

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

/** The heading over one day of the log: "Today", "Yesterday" or "Monday, 21 December 2026". */
export function dayInWords(iso: string, now = new Date()): string {
  const date = new Date(iso);
  // Rounded: a day with a clock change is 23 or 25 hours long.
  const ago = Math.round(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) /
      86_400_000,
  );
  if (ago === 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  return dayFormat.format(date);
}

/** "14:05", in the time zone of this device. */
export const clockTime = (iso: string) => timeFormat.format(new Date(iso));

/** Local calendar day of a timestamp, for grouping the log by day. */
export function dayKey(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}
