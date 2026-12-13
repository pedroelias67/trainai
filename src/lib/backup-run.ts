// Taking a copy and sending it, in one place.
//
// The cron and the "send now" button go through the same function on purpose:
// a schedule you cannot test by hand is a schedule you find out about on the
// day it mattered. Pressing the button exercises exactly what the cron does,
// including the email, so a working button is evidence the schedule works.

import { gzipSync } from "node:zlib";
import * as Sentry from "@sentry/nextjs";
import { backupFilename, buildBackup, rowCount } from "@/lib/backup";
import { readConfig, recordRun } from "@/lib/backup-settings";
import { dueToday } from "@/lib/backup-schedule";
import { sendBackupEmail } from "@/lib/email";
import { ADMIN_EMAIL } from "@/lib/admin";

export type RunOutcome = {
  status: "OK" | "FAILED" | "SKIPPED";
  reason?: string;
  sentTo?: string;
  sizeBytes?: number;
  rowCount?: number;
  counts?: Record<string, number>;
  /** Resend's id. "Accepted by Resend" is all an OK here claims. */
  messageId?: string | null;
  error?: string;
};

/**
 * Builds the copy and emails it.
 *
 * `force` is the button: it ignores the schedule but still honours the rest of
 * the configuration, so what arrives is what would have arrived tonight.
 */
export async function runBackupToEmail(
  opts: { trigger: "SCHEDULED" | "MANUAL"; force?: boolean }
): Promise<RunOutcome> {
  const startedAt = new Date();
  const config = await readConfig();

  if (!opts.force) {
    const { due, reason } = dueToday(config, startedAt);
    if (!due) {
      // Recorded, not silent: "it decided not to" and "it broke" look identical
      // from the outside, and the panel has to be able to tell them apart.
      await recordRun({ trigger: opts.trigger, destination: "EMAIL", status: "SKIPPED", error: reason }, startedAt);
      return { status: "SKIPPED", reason };
    }
  }

  const destino = config.emailTo || ADMIN_EMAIL;

  try {
    const backup = await buildBackup(startedAt, config.skipTables);
    const json = JSON.stringify(backup);
    const gzipped = gzipSync(Buffer.from(json, "utf8"));
    const total = rowCount(backup);

    const messageId = await sendBackupEmail({
      to: destino,
      filename: `${backupFilename(startedAt)}.gz`,
      gzipped,
      takenAt: startedAt,
      rowCount: total,
      counts: backup.counts,
      skipped: backup.skipped,
    });

    await recordRun({
      trigger: opts.trigger, destination: "EMAIL", status: "OK",
      sizeBytes: gzipped.length, rowCount: total, counts: backup.counts,
      sentTo: destino, messageId,
    }, startedAt);

    return {
      status: "OK", sentTo: destino, sizeBytes: gzipped.length,
      rowCount: total, counts: backup.counts, messageId,
    };
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : "erro desconhecido";
    Sentry.captureException(e, { tags: { stage: "backup-email" } });
    await recordRun({
      trigger: opts.trigger, destination: "EMAIL", status: "FAILED",
      sentTo: destino, error: mensagem,
    }, startedAt);
    return { status: "FAILED", error: mensagem, sentTo: destino };
  }
}
