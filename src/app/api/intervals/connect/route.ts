export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkIntervalsConnection, verifyApiKey } from "@/lib/intervals-icu";
import { recordIntervalsCheck, THRESHOLD_MISSING_WARNING, WATCH_UPLOAD_WARNING } from "@/lib/intervals-connection";
import { getSessionUserId } from "@/lib/session";

/** Stores an Intervals.icu API key after checking it actually works. */
export async function POST(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const athlete = await prisma.athlete.findUnique({ where: { userId }, select: { id: true } });
  if (!athlete) return NextResponse.json({ error: "Atleta não encontrado" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
  if (!apiKey) return NextResponse.json({ error: "Chave em falta" }, { status: 400 });

  const account = await verifyApiKey(apiKey);
  if (!account) {
    return NextResponse.json(
      { error: "Chave inválida. Confirma em intervals.icu → Settings → Developer Settings." },
      { status: 400 }
    );
  }

  await prisma.athlete.update({
    where: { id: athlete.id },
    data: {
      intervalsIcuApiKey: apiKey, intervalsIcuAthleteId: account.id,
      // A new key starts clean; whatever failed was about the old one.
      intervalsIcuPushError: null, intervalsIcuHasRunThreshold: null, intervalsIcuCheckedAt: null,
    },
  });

  // Checked now, while the athlete is on the page with Intervals.icu open in
  // another tab, rather than discovered mid-run when the watch shows no pace.
  const check = await checkIntervalsConnection(apiKey, account.id);
  await recordIntervalsCheck(athlete.id, check);

  // Said in the order the athlete would hit them. A device that receives
  // nothing makes the threshold pace moot: there is no workout for it to be
  // missing from.
  const warning = (() => {
    if (check.status !== "ok") return null;

    if (check.watch && check.watch.receiving.length === 0) {
      const marca = check.watch.silent[0];
      return marca
        ? `${WATCH_UPLOAD_WARNING}. O teu ${marca} está ligado ao Intervals.icu, mas falta marcar, no bloco dessa marca, a opção de enviar treinos planeados para o calendário.`
        : `${WATCH_UPLOAD_WARNING}. Ainda não há nenhum relógio ligado ao Intervals.icu — liga a tua marca em Settings.`;
    }

    if (check.hasRunThreshold === false) {
      return `${THRESHOLD_MISSING_WARNING}. Em intervals.icu → Settings → Corrida → Definições de Ritmo, preenche o "Ritmo de limiar".`;
    }

    return null;
  })();

  return NextResponse.json({ ok: true, athleteName: account.name, warning });
}

/** Forgets the key, leaving anything already on the Intervals.icu calendar in place. */
export async function DELETE() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  await prisma.athlete.update({
    where: { userId },
    data: {
      intervalsIcuApiKey: null, intervalsIcuAthleteId: null,
      intervalsIcuPushError: null, intervalsIcuHasRunThreshold: null, intervalsIcuCheckedAt: null,
    },
  });

  return NextResponse.json({ ok: true });
}
