/**
 * The language of the text the poster prints: weekday and month names, the fixed labels and the Belgian holiday names.
 * Our own tables (no Intl), so every browser prints the same. Rule: every name starts with a capital letter, because on
 * the poster each one is a label; the theme's text-transform may still set the case.
 */
export type Lang = 'en' | 'nl' | 'fr' | 'de';
export type NameLength = 'short' | 'long';
export interface PosterLocale { lang: Lang; weekdays: NameLength; months: NameLength }

export const LANGS: readonly Lang[] = ['en', 'nl', 'fr', 'de'];
/** Each language in its own words, for the editor's options. */
export const LANG_LABELS: Record<Lang, string> = { en: 'English', nl: 'Nederlands', fr: 'Français', de: 'Deutsch' };
export const DEFAULT_LOCALE: PosterLocale = { lang: 'en', weekdays: 'short', months: 'short' };

const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang);
const isLength = (v: unknown): v is NameLength => v === 'short' || v === 'long';

/** Always a fresh object; a missing or junk field takes the default. */
export function parseLocale(value: unknown): PosterLocale {
  const input = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    lang: isLang(input['lang']) ? input['lang'] : DEFAULT_LOCALE.lang,
    weekdays: isLength(input['weekdays']) ? input['weekdays'] : DEFAULT_LOCALE.weekdays,
    months: isLength(input['months']) ? input['months'] : DEFAULT_LOCALE.months,
  };
}

/** Monday first. */
const WEEKDAY_LONG: Record<Lang, readonly string[]> = {
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  nl: ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'],
  fr: ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'],
  de: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
};
const WEEKDAY_SHORT: Record<Lang, readonly string[]> = {
  en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  nl: ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'],
  fr: ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'],
  de: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
};
const MONTH_LONG: Record<Lang, readonly string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  nl: ['Januari', 'Februari', 'Maart', 'April', 'Mei', 'Juni', 'Juli', 'Augustus', 'September', 'Oktober', 'November', 'December'],
  fr: ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'],
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
};
const MONTH_SHORT: Record<Lang, readonly string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  nl: ['Jan', 'Feb', 'Mrt', 'Apr', 'Mei', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec'],
  fr: ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'],
  de: ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
};

/** `index` 0 = Monday ... 6 = Sunday. */
export function weekdayName(index: number, lang: Lang = 'en', length: NameLength = 'short'): string {
  return (length === 'long' ? WEEKDAY_LONG : WEEKDAY_SHORT)[lang][index] ?? '';
}

/** One letter (M T W ...), from the long name so it always matches it. */
export function weekdayInitialOf(index: number, lang: Lang = 'en'): string {
  return weekdayName(index, lang, 'long').charAt(0);
}

/** `month` 1 = January ... 12 = December. */
export function monthName(month: number, lang: Lang = 'en', length: NameLength = 'short'): string {
  return (length === 'long' ? MONTH_LONG : MONTH_SHORT)[lang][month - 1] ?? '';
}

export const weekdayNames = (lang: Lang, length: NameLength): string[] => Array.from({ length: 7 }, (_, i) => weekdayName(i, lang, length));
export const monthNames = (lang: Lang, length: NameLength): string[] => Array.from({ length: 12 }, (_, i) => monthName(i + 1, lang, length));

/** The fixed words the poster prints. */
export interface PosterWords {
  /** The months grid corner over the 1 ... 31 header. */
  date: string;
  yearPlan: string;
  bigGoal: string;
  adventures: string;
  habits: string;
  todo: string;
  notes: string;
  legend: string;
  publicHolidays: string;
  schoolHolidays: string;
  /** The legend entry for the weekend shade. */
  weekend: string;
  doneToday: string;
  /** The quarter letter: Q1 (en, de), K1 (nl, kwartaal), T1 (fr, trimestre). */
  quarter: string;
  /** Built-in category names, by category id. */
  categories: Record<'birthday' | 'vacation' | 'event', string>;
  more: (n: number) => string;
  daysThisQuarter: (n: number) => string;
}

export const WORDS: Record<Lang, PosterWords> = {
  en: {
    date: 'Date', yearPlan: 'Year plan', bigGoal: 'Big goal', adventures: 'Adventures', habits: 'Habits', todo: 'To-do', notes: 'Notes',
    legend: 'Legend', publicHolidays: 'Public holidays', schoolHolidays: 'School holidays', weekend: 'Weekend', doneToday: 'Done today', quarter: 'Q',
    categories: { birthday: 'Birthday', vacation: 'Vacation', event: 'Event' },
    more: (n) => `+${n} more`,
    daysThisQuarter: (n) => `${n} ${n === 1 ? 'day' : 'days'} this quarter`,
  },
  nl: {
    date: 'Datum', yearPlan: 'Jaarplan', bigGoal: 'Groot doel', adventures: 'Avonturen', habits: 'Gewoontes', todo: 'Te doen', notes: 'Notities',
    legend: 'Legende', publicHolidays: 'Feestdagen', schoolHolidays: 'Schoolvakanties', weekend: 'Weekend', doneToday: 'Vandaag gedaan', quarter: 'K',
    categories: { birthday: 'Verjaardag', vacation: 'Vakantie', event: 'Activiteit' },
    more: (n) => `+${n} meer`,
    daysThisQuarter: (n) => `${n} ${n === 1 ? 'dag' : 'dagen'} dit kwartaal`,
  },
  fr: {
    date: 'Date', yearPlan: "Plan de l'année", bigGoal: 'Grand objectif', adventures: 'Aventures', habits: 'Habitudes', todo: 'À faire', notes: 'Notes',
    legend: 'Légende', publicHolidays: 'Jours fériés', schoolHolidays: 'Vacances scolaires', weekend: 'Week-end', doneToday: "Fait aujourd'hui", quarter: 'T',
    categories: { birthday: 'Anniversaire', vacation: 'Vacances', event: 'Événement' },
    more: (n) => `+${n} de plus`,
    daysThisQuarter: (n) => `${n} ${n === 1 ? 'jour' : 'jours'} ce trimestre`,
  },
  de: {
    date: 'Datum', yearPlan: 'Jahresplan', bigGoal: 'Großes Ziel', adventures: 'Abenteuer', habits: 'Gewohnheiten', todo: 'Aufgaben', notes: 'Notizen',
    legend: 'Legende', publicHolidays: 'Feiertage', schoolHolidays: 'Schulferien', weekend: 'Wochenende', doneToday: 'Heute erledigt', quarter: 'Q',
    categories: { birthday: 'Geburtstag', vacation: 'Urlaub', event: 'Termin' },
    more: (n) => `+${n} weitere`,
    daysThisQuarter: (n) => `${n} ${n === 1 ? 'Tag' : 'Tage'} in diesem Quartal`,
  },
};

/**
 * A default the user may have renamed: still the English default prints in the poster language, anything else prints as typed.
 * (User text is never translated.)
 */
export function defaultOrOwn(value: string, englishDefault: string, translated: string): string {
  return value === englishDefault ? translated : value;
}

export type PublicHolidayId =
  | 'newYear' | 'easterMonday' | 'labourDay' | 'ascension' | 'whitMonday' | 'nationalDay' | 'assumption' | 'allSaints' | 'armistice' | 'christmas';

export const PUBLIC_HOLIDAY_NAMES: Record<PublicHolidayId, Record<Lang, string>> = {
  newYear: { en: "New Year's Day", nl: 'Nieuwjaar', fr: "Jour de l'An", de: 'Neujahr' },
  easterMonday: { en: 'Easter Monday', nl: 'Paasmaandag', fr: 'Lundi de Pâques', de: 'Ostermontag' },
  labourDay: { en: 'Labour Day', nl: 'Dag van de Arbeid', fr: 'Fête du Travail', de: 'Tag der Arbeit' },
  ascension: { en: 'Ascension Day', nl: 'O.L.H. Hemelvaart', fr: 'Ascension', de: 'Christi Himmelfahrt' },
  whitMonday: { en: 'Whit Monday', nl: 'Pinkstermaandag', fr: 'Lundi de Pentecôte', de: 'Pfingstmontag' },
  nationalDay: { en: 'Belgian National Day', nl: 'Nationale feestdag', fr: 'Fête nationale', de: 'Nationalfeiertag' },
  assumption: { en: 'Assumption Day', nl: 'O.L.V. Hemelvaart', fr: 'Assomption', de: 'Mariä Himmelfahrt' },
  allSaints: { en: "All Saints' Day", nl: 'Allerheiligen', fr: 'Toussaint', de: 'Allerheiligen' },
  armistice: { en: 'Armistice Day', nl: 'Wapenstilstand', fr: 'Armistice', de: 'Waffenstillstand' },
  christmas: { en: 'Christmas Day', nl: 'Kerstmis', fr: 'Noël', de: 'Weihnachten' },
};

/** The school-holiday names the bundled data uses (OpenHolidays, English), in the other languages. */
const SCHOOL_HOLIDAY_NAMES: Record<string, Record<Exclude<Lang, 'en'>, string>> = {
  'Winter Holidays': { nl: 'Kerstvakantie', fr: "Vacances d'hiver", de: 'Weihnachtsferien' },
  'Carnival Holidays': { nl: 'Krokusvakantie', fr: 'Vacances de détente', de: 'Karnevalsferien' },
  'Spring Holidays': { nl: 'Paasvakantie', fr: 'Vacances de printemps', de: 'Osterferien' },
  'Summer Holidays': { nl: 'Zomervakantie', fr: "Vacances d'été", de: 'Sommerferien' },
  'All Saints Holidays': { nl: 'Herfstvakantie', fr: "Vacances d'automne", de: 'Herbstferien' },
  'Day of the French-speaking Community': { nl: 'Feest van de Franse Gemeenschap', fr: 'Fête de la Fédération Wallonie-Bruxelles', de: 'Tag der Französischen Gemeinschaft' },
  'Day of the German-speaking Community': { nl: 'Feest van de Duitstalige Gemeenschap', fr: 'Fête de la Communauté germanophone', de: 'Tag der Deutschsprachigen Gemeinschaft' },
};

/** A school-holiday name in the poster language; a name we do not know stays as the data has it. */
export function schoolHolidayName(name: string, lang: Lang): string {
  return lang === 'en' ? name : (SCHOOL_HOLIDAY_NAMES[name]?.[lang] ?? name);
}

/**
 * Whether every one of `names` fits `boxMm` at `fontMm`. A plain estimate: characters x an average glyph width (`charEm`,
 * in em, tracking included). Renderers use it to print long names only where they fit and fall back to short ones.
 */
export function namesFit(names: readonly string[], fontMm: number, boxMm: number, charEm: number): boolean {
  return names.every((n) => n.length * fontMm * charEm <= boxMm + 1e-6);
}

/** Width (mm) the longest of `names` needs at `fontMm`. */
export function longestMm(names: readonly string[], fontMm: number, charEm: number): number {
  return Math.max(0, ...names.map((n) => n.length * fontMm * charEm));
}
