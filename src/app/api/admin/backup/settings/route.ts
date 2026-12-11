export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, ADMIN_EMAIL } from "@/lib/admin";
import { readConfig, writeConfig, recentRuns } from "@/lib/backup-settings";
import { nextRun, CRON_HOUR_UTC } from "@/lib/backup-schedule";
import { TABLE_ORDER } from "@/lib/backup";

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
  }

  const config = await readConfig();
  return NextResponse.json({
    config,
    // So the panel can name the default destination rather than show an empty
    // field that silently means "to me".
    defaultEmail: ADMIN_EMAIL,
    cronHourUtc: CRON_HOUR_UTC,
    nextRun: nextRun(config)?.toISOString() ?? null,
    tables: TABLE_ORDER,
    runs: await recentRuns(8),
  });
}

export async function PUT(req: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const config = await writeConfig({
      enabled: body.enabled,
      frequency: body.frequency,
      weekday: body.weekday,
      emailTo: body.emailTo,
      skipTables: body.skipTables,
    });
    return NextResponse.json({
      config,
      nextRun: nextRun(config)?.toISOString() ?? null,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Configuração inválida" },
      { status: 400 }
    );
  }
}
