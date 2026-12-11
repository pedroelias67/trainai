export const dynamic = "force-dynamic";
// Reading every table and gzipping it is seconds, not minutes, but the ceiling
// is cheap and a database that grows should not start failing silently.
export const maxDuration = 300;

import { NextRequest, NextResponse } from "next/server";
import { runBackupToEmail } from "@/lib/backup-run";

// Called by Vercel Cron daily, at 03:00 UTC. Whether today counts is decided
// by the configuration in the admin panel — see lib/backup-schedule.ts, which
// explains why the hour lives here and the frequency lives there.
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const resultado = await runBackupToEmail({ trigger: "SCHEDULED" });

  // A failure is reported as a failure: a 200 here would make the Vercel log
  // say the job succeeded on the night the copy did not happen.
  return NextResponse.json(resultado, { status: resultado.status === "FAILED" ? 500 : 200 });
}
