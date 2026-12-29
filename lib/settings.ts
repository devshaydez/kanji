export interface UserSettings {
  reminders: boolean;
  leaderboardOptIn: boolean;
  longerCheckinTime: boolean;
  darkReader: boolean;
  fontSize: number;
  reminderKinds: {
    readingDay: boolean;
    milestoneDue: boolean;
    deadlineSoon: boolean;
    moneyReturned: boolean;
  };
  readingGenres: string[];
  readingDays: string[];
  sessionMinutes: number;
  reminderTime: string;
  timezone: string;
  onboardingCompleted: boolean;
}

export const defaultSettings = (): UserSettings => ({
  reminders: true,
  leaderboardOptIn: false,
  longerCheckinTime: false,
  darkReader: false,
  fontSize: 19,
  reminderKinds: {
    readingDay: true,
    milestoneDue: true,
    deadlineSoon: true,
    moneyReturned: true,
  },
  readingGenres: [],
  readingDays: [],
  sessionMinutes: 20,
  reminderTime: "19:00",
  timezone: "UTC",
  onboardingCompleted: false,
});

const cleanStrings = (value: unknown, maxItems: number, maxLength: number) =>
  Array.isArray(value)
    ? [...new Set(value.filter((v): v is string => typeof v === "string").map((v) => v.trim().slice(0, maxLength)).filter(Boolean))].slice(0, maxItems)
    : [];

export function validTimezone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 80) return false;
  try { Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
}

/** Fill defaults for accounts created before a setting existed. */
export function normalizeSettings(input: Partial<UserSettings> | undefined | null): UserSettings {
  const base = defaultSettings();
  const s = (input ?? {}) as Partial<UserSettings>;
  const kinds = (s.reminderKinds ?? {}) as Partial<UserSettings["reminderKinds"]>;
  return {
    reminders: typeof s.reminders === "boolean" ? s.reminders : base.reminders,
    leaderboardOptIn: typeof s.leaderboardOptIn === "boolean" ? s.leaderboardOptIn : base.leaderboardOptIn,
    longerCheckinTime: typeof s.longerCheckinTime === "boolean" ? s.longerCheckinTime : base.longerCheckinTime,
    darkReader: typeof s.darkReader === "boolean" ? s.darkReader : base.darkReader,
    fontSize: typeof s.fontSize === "number" && Number.isFinite(s.fontSize) ? Math.min(26, Math.max(15, s.fontSize)) : base.fontSize,
    reminderKinds: {
      readingDay: typeof kinds.readingDay === "boolean" ? kinds.readingDay : true,
      milestoneDue: typeof kinds.milestoneDue === "boolean" ? kinds.milestoneDue : true,
      deadlineSoon: typeof kinds.deadlineSoon === "boolean" ? kinds.deadlineSoon : true,
      moneyReturned: typeof kinds.moneyReturned === "boolean" ? kinds.moneyReturned : true,
    },
    readingGenres: cleanStrings(s.readingGenres, 12, 60),
    readingDays: cleanStrings(s.readingDays, 7, 20),
    sessionMinutes: typeof s.sessionMinutes === "number" && Number.isFinite(s.sessionMinutes)
      ? Math.min(180, Math.max(5, Math.round(s.sessionMinutes)))
      : base.sessionMinutes,
    onboardingCompleted: typeof s.onboardingCompleted === "boolean" ? s.onboardingCompleted : false,
    reminderTime: typeof s.reminderTime === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s.reminderTime) ? s.reminderTime : base.reminderTime,
    timezone: validTimezone(s.timezone) ? s.timezone : base.timezone,
  };
}

/** Apply a client patch, accepting only known, validated fields. */
export function patchSettings(current: Partial<UserSettings> | undefined | null, patch: Record<string, unknown>): UserSettings {
  const next = normalizeSettings(current);
  for (const key of ["reminders", "leaderboardOptIn", "longerCheckinTime", "darkReader", "onboardingCompleted"] as const) {
    if (typeof patch[key] === "boolean") next[key] = patch[key] as boolean;
  }
  if (typeof patch.fontSize === "number") next.fontSize = Math.min(26, Math.max(15, patch.fontSize));
  if (patch.reminderKinds && typeof patch.reminderKinds === "object") {
    const kinds = patch.reminderKinds as Record<string, unknown>;
    for (const key of ["readingDay", "milestoneDue", "deadlineSoon", "moneyReturned"] as const) {
      if (typeof kinds[key] === "boolean") next.reminderKinds[key] = kinds[key] as boolean;
    }
  }
  if (Array.isArray(patch.readingGenres)) next.readingGenres = cleanStrings(patch.readingGenres, 12, 60);
  if (Array.isArray(patch.readingDays)) next.readingDays = cleanStrings(patch.readingDays, 7, 20);
  if (typeof patch.sessionMinutes === "number") next.sessionMinutes = Math.min(180, Math.max(5, Math.round(patch.sessionMinutes)));
  if (typeof patch.reminderTime === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(patch.reminderTime)) next.reminderTime = patch.reminderTime;
  if (validTimezone(patch.timezone)) next.timezone = patch.timezone;
  return next;
}
