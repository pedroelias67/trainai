// Reading and writing the backup configuration, and recording what ran.
//
// One row, always the same id. An upsert rather than a seed, so a fresh
// database and a long-running one behave identically and nobody has to
// remember a migration step.

import { prisma } from "@/lib/prisma";
import { DEFAULT_CONFIG, type BackupConfig } from "@/lib/backup-schedule";
import { TABLE_ORDER } from "@/lib/backup";

const ID = "singleton";

export async function readConfig(): Promise<BackupConfig> {
  const linha = await prisma.backupSetting.findUnique({ where: { id: ID } });
  if (!linha) return DEFAULT_CONFIG;
  return {
    enabled: linha.enabled,
    frequency: linha.frequency,
    weekday: linha.weekday,
    emailTo: linha.emailTo,
    skipTables: linha.skipTables,
  };
}

/** Rejects a setting that cannot mean anything, rather than storing it. */
export function validateConfig(entrada: Partial<BackupConfig>): string | null {
  if (entrada.frequency != null && !["DAILY", "WEEKLY"].includes(entrada.frequency)) {
    return "A frequência tem de ser DAILY ou WEEKLY.";
  }
  if (entrada.weekday != null && (!Number.isInteger(entrada.weekday) || entrada.weekday < 0 || entrada.weekday > 6)) {
    return "O dia da semana tem de ser um número de 0 (domingo) a 6.";
  }
  if (entrada.emailTo != null && entrada.emailTo !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entrada.emailTo)) {
    return "O email de destino não é válido.";
  }
  if (entrada.skipTables != null) {
    const desconhecidas = entrada.skipTables.filter(t => !TABLE_ORDER.includes(t));
    if (desconhecidas.length > 0) {
      return `Tabelas desconhecidas: ${desconhecidas.join(", ")}.`;
    }
    // Leaving out the accounts leaves a file that cannot be read back: every
    // other table points at an athlete, and an athlete points at a user.
    const essenciais = ["User", "Athlete"].filter(t => entrada.skipTables!.includes(t));
    if (essenciais.length > 0) {
      return `${essenciais.join(" e ")} não pode ficar de fora: sem isso a cópia não se consegue repor.`;
    }
  }
  return null;
}

export async function writeConfig(entrada: Partial<BackupConfig>): Promise<BackupConfig> {
  const problema = validateConfig(entrada);
  if (problema) throw new Error(problema);

  const dados = {
    ...(entrada.enabled != null ? { enabled: entrada.enabled } : {}),
    ...(entrada.frequency != null ? { frequency: entrada.frequency } : {}),
    ...(entrada.weekday != null ? { weekday: entrada.weekday } : {}),
    ...(entrada.emailTo !== undefined ? { emailTo: entrada.emailTo || null } : {}),
    ...(entrada.skipTables != null ? { skipTables: entrada.skipTables } : {}),
  };

  const linha = await prisma.backupSetting.upsert({
    where: { id: ID },
    create: { id: ID, ...DEFAULT_CONFIG, emailTo: DEFAULT_CONFIG.emailTo, ...dados },
    update: dados,
  });
  return {
    enabled: linha.enabled,
    frequency: linha.frequency,
    weekday: linha.weekday,
    emailTo: linha.emailTo,
    skipTables: linha.skipTables,
  };
}

export type RunRecord = {
  trigger: "SCHEDULED" | "MANUAL";
  destination: "EMAIL" | "DOWNLOAD";
  status: "OK" | "FAILED" | "SKIPPED";
  sizeBytes?: number | null;
  rowCount?: number | null;
  counts?: Record<string, number> | null;
  sentTo?: string | null;
  /** Resend's own id for the message, when there is one. */
  messageId?: string | null;
  error?: string | null;
};

/** Writes the line that answers "did last night's copy happen?". */
export async function recordRun(r: RunRecord, startedAt = new Date()) {
  await prisma.backupRun.create({
    data: {
      startedAt,
      finishedAt: new Date(),
      trigger: r.trigger,
      destination: r.destination,
      status: r.status,
      sizeBytes: r.sizeBytes ?? null,
      rowCount: r.rowCount ?? null,
      counts: (r.counts ?? undefined) as never,
      sentTo: r.sentTo ?? null,
      messageId: r.messageId ?? null,
      // Truncated: a stack trace in a status panel is noise, and the full one
      // is in Sentry.
      error: r.error ? r.error.slice(0, 500) : null,
    },
  });
}

export async function recentRuns(limit = 10) {
  return prisma.backupRun.findMany({ orderBy: { startedAt: "desc" }, take: limit });
}
