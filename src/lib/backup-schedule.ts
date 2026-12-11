// Deciding whether today is a day to take a copy.
//
// The Vercel cron fires once a day, at a fixed hour written in vercel.json —
// that part cannot be configured from the panel, because the platform reads the
// schedule from the file at deploy time, not from the database. So the cron
// fires every day and this decides whether today counts. The panel therefore
// offers frequency and weekday, and states the hour as a fact rather than
// pretending it is a choice.

export type BackupFrequency = "DAILY" | "WEEKLY";

export type BackupConfig = {
  enabled: boolean;
  frequency: string;
  /** 0 = Sunday, as getUTCDay() counts. */
  weekday: number;
  emailTo: string | null;
  skipTables: string[];
};

export const DEFAULT_CONFIG: BackupConfig = {
  enabled: false,
  frequency: "WEEKLY",
  weekday: 1,
  emailTo: null,
  skipTables: [],
};

/** The hour the cron fires, UTC. Must match the entry in vercel.json. */
export const CRON_HOUR_UTC = 3;

const DIAS = [
  "domingo", "segunda-feira", "terça-feira", "quarta-feira",
  "quinta-feira", "sexta-feira", "sábado",
];

/** The weekday name, for a screen or an email. */
export const weekdayName = (d: number) => DIAS[((d % 7) + 7) % 7];

/**
 * Whether the copy should run now, and the sentence that says why.
 *
 * The reason travels with the answer because a backup that silently decided not
 * to run is indistinguishable from one that broke, and the difference is the
 * whole point of looking.
 */
export function dueToday(
  config: BackupConfig,
  now: Date = new Date()
): { due: boolean; reason: string } {
  if (!config.enabled) {
    return { due: false, reason: "A cópia automática está desligada." };
  }
  if (config.frequency === "DAILY") {
    return { due: true, reason: "Cópia diária." };
  }
  if (config.frequency !== "WEEKLY") {
    // An unknown value is not a licence to do nothing quietly: a weekly copy is
    // the safer reading of a corrupted setting than no copy at all.
    return { due: now.getUTCDay() === DEFAULT_CONFIG.weekday, reason:
      `Frequência "${config.frequency}" não reconhecida — tratada como semanal à ${weekdayName(DEFAULT_CONFIG.weekday)}.` };
  }

  const hoje = now.getUTCDay();
  const dia = ((config.weekday % 7) + 7) % 7;
  return hoje === dia
    ? { due: true, reason: `Cópia semanal à ${weekdayName(dia)}.` }
    : { due: false, reason: `Hoje é ${weekdayName(hoje)}; a cópia semanal é à ${weekdayName(dia)}.` };
}

/** When the next copy is expected, so the panel can say it in advance. */
export function nextRun(config: BackupConfig, now: Date = new Date()): Date | null {
  if (!config.enabled) return null;

  const proxima = new Date(Date.UTC(
    now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), CRON_HOUR_UTC, 0, 0
  ));
  // Today's slot has already passed, so the earliest candidate is tomorrow.
  if (proxima <= now) proxima.setUTCDate(proxima.getUTCDate() + 1);

  if (config.frequency === "DAILY") return proxima;

  const alvo = ((config.weekday % 7) + 7) % 7;
  // At most seven hops: one of them is the weekday we want.
  for (let i = 0; i < 7; i++) {
    if (proxima.getUTCDay() === alvo) return proxima;
    proxima.setUTCDate(proxima.getUTCDate() + 1);
  }
  return proxima;
}

/** A size in bytes, for a human. */
export function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
