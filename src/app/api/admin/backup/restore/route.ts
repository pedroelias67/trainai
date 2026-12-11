export const dynamic = "force-dynamic";
export const maxDuration = 300;

import { NextRequest, NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { requireAdmin } from "@/lib/admin";
import { parseBackup, summariseBackup, planRestore, restoreAthlete } from "@/lib/backup-restore";
import { gunzipSync } from "node:zlib";

/**
 * Three steps, one route, chosen by `mode`:
 *
 *   inspect  — what is in this file. Reads only.
 *   plan     — what a restore would change. Reads only.
 *   apply    — does it, for one athlete, in a transaction.
 *
 * `apply` requires the athlete id AND the file's own takenAt echoed back, so a
 * stale panel cannot restore a file the admin is no longer looking at.
 */
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
  }

  try {
    const form = await req.formData();
    const mode = String(form.get("mode") ?? "inspect");
    const ficheiro = form.get("file");
    if (!(ficheiro instanceof File)) {
      return NextResponse.json({ error: "Falta o ficheiro da cópia." }, { status: 400 });
    }

    const bytes = Buffer.from(await ficheiro.arrayBuffer());
    // The emailed copy arrives gzipped, and asking an admin to gunzip it before
    // uploading is a step they would skip and then wonder why nothing worked.
    const texto = ficheiro.name.endsWith(".gz")
      ? gunzipSync(bytes).toString("utf8")
      : bytes.toString("utf8");

    const backup = parseBackup(texto);

    if (mode === "inspect") {
      return NextResponse.json({ summary: summariseBackup(backup) });
    }

    const athleteId = String(form.get("athleteId") ?? "");
    if (!athleteId) {
      return NextResponse.json({ error: "Escolhe o atleta a repor." }, { status: 400 });
    }

    if (mode === "plan") {
      return NextResponse.json({ plan: await planRestore(backup, athleteId) });
    }

    if (mode === "apply") {
      // The confirmation is the file's own timestamp, typed by nobody: the
      // panel echoes what it showed. If the admin reloaded and picked another
      // file meanwhile, this stops the write instead of restoring the wrong day.
      const confirmado = String(form.get("confirmTakenAt") ?? "");
      if (confirmado !== backup.takenAt) {
        return NextResponse.json(
          { error: "A confirmação não corresponde a este ficheiro. Volta a inspecioná-lo." },
          { status: 409 }
        );
      }
      const resultado = await restoreAthlete(backup, athleteId);
      return NextResponse.json({ result: resultado });
    }

    return NextResponse.json({ error: `Modo "${mode}" desconhecido.` }, { status: 400 });
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : "Erro ao ler a cópia";
    Sentry.captureException(e, { tags: { stage: "backup-restore" } });
    return NextResponse.json({ error: mensagem }, { status: 400 });
  }
}
