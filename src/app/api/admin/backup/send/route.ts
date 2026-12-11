export const dynamic = "force-dynamic";
export const maxDuration = 300;

import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { runBackupToEmail } from "@/lib/backup-run";

/**
 * Sends a copy by email right now.
 *
 * The same function the cron calls, with the schedule ignored — so pressing
 * this is a real test of tonight's copy, not a separate code path that happens
 * to look similar.
 */
export async function POST() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
  }

  const resultado = await runBackupToEmail({ trigger: "MANUAL", force: true });
  return NextResponse.json(resultado, { status: resultado.status === "FAILED" ? 502 : 200 });
}
