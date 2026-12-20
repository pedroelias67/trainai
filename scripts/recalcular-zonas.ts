/**
 * Vai buscar à Strava os batimentos das atividades já guardadas e escreve-lhes
 * o histograma, para o tempo por zona passar a ser contado nas zonas desta app.
 *
 * Porquê isto existe: até agora guardava-se em `Activity.hrZones` os baldes que
 * a Strava devolve, desenhados contra a máxima configurada *lá*. Os ecrãs
 * pintavam-nos como "Z1..Z5" enquanto a página das Zonas mostrava as fronteiras
 * que esta app calcula por Karvonen. As duas contas discordam — para o Pedro,
 * 143 bpm é Z4 na Strava e Z3 aqui.
 *
 * O `hrHistogram` (segundos em cada batimento) corrige isso, mas só é escrito
 * na sincronização, por isso as atividades antigas ficariam com os baldes da
 * Strava para sempre. A sincronização manual reimporta os últimos 28 dias a
 * cada carregada e trata desse mês sozinha; isto é para o resto do histórico.
 * Não se pode recalcular a partir do que está na base: uma vez somado o tempo
 * em cinco caixas com outras fronteiras, não há como voltar a cortá-lo — e os
 * streams não são guardados. Tem mesmo de se pedir à Strava outra vez.
 *
 * Enquanto não correr, nada fica errado: uma atividade sem histograma mostra os
 * baldes da Strava, ditos pelo nome no ecrã. Nenhuma régua se mistura com a
 * outra.
 *
 *   npx tsx@4 scripts/recalcular-zonas.ts            (corre)
 *   npx tsx@4 scripts/recalcular-zonas.ts --so-ver   (conta, não mexe)
 *   npx tsx@4 scripts/recalcular-zonas.ts --limite 50
 *
 * A Strava deixa fazer 100 pedidos por 15 minutos e 1000 por dia. Isto espera
 * entre pedidos e pára a direito num 429, para a conta não ficar de castigo.
 */
import { PrismaClient, Prisma } from "@prisma/client";
import { getStravaActivityStreams } from "../src/lib/strava";
import { getValidStravaToken } from "../src/lib/strava-connection";
import { histogramaDeStreams } from "../src/lib/activity-zones";

const prisma = new PrismaClient();
const soVer = process.argv.includes("--so-ver");
const limite = (() => {
  const i = process.argv.indexOf("--limite");
  const n = i >= 0 ? Number(process.argv[i + 1]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : Infinity;
})();

/** 9 segundos entre pedidos: 100 por 15 minutos é um a cada 9. */
const ESPERA_MS = 9000;
const dorme = (ms: number) => new Promise(r => setTimeout(r, ms));

async function main() {
  const atletas = await prisma.athlete.findMany({
    where: { stravaConnected: true },
    include: { user: { select: { email: true } } },
  });

  if (atletas.length === 0) {
    console.log("Nenhum atleta com o Strava ligado. Nada a fazer.");
    return;
  }

  let escritas = 0;
  let semBatimentos = 0;
  let falhadas = 0;

  for (const atleta of atletas) {
    // Só as que têm batimentos e ainda não têm histograma. Sem FC média não há
    // stream de batimentos para ir buscar, e o pedido seria gasto à toa.
    const porFazer = await prisma.activity.findMany({
      where: {
        athleteId: atleta.id,
        // Duas maneiras de não ter histograma: a coluna é NULL (linhas de antes
        // de ela existir) ou guarda um `null` de JSON (a sincronização escreve
        // Prisma.JsonNull quando a atividade não trouxe batimentos).
        OR: [
          { hrHistogram: { equals: Prisma.DbNull } },
          { hrHistogram: { equals: Prisma.JsonNull } },
        ],
        avgHR: { not: null },
        garminActivityId: { not: null },
      },
      select: { id: true, garminActivityId: true, date: true, name: true },
      orderBy: { date: "desc" },
    });

    console.log(
      `\n${atleta.user.email}: ${porFazer.length} atividade(s) com batimentos e sem histograma.`
    );
    if (soVer || porFazer.length === 0) continue;

    let token: string;
    try {
      token = await getValidStravaToken(atleta);
    } catch {
      console.error("  O Strava não aceitou a ligação deste atleta. Passo à frente.");
      continue;
    }

    for (const atividade of porFazer) {
      if (escritas + semBatimentos + falhadas >= limite) {
        console.log(`\nCheguei ao limite de ${limite}. Corre outra vez para continuar.`);
        return;
      }

      const quando = atividade.date.toISOString().slice(0, 10);
      try {
        const streams = await getStravaActivityStreams(Number(atividade.garminActivityId), token);
        const histograma = histogramaDeStreams(
          streams.heartrate?.data as Array<number | null> | undefined,
          streams.time?.data as Array<number | null> | undefined
        );

        if (!histograma) {
          // Passadeira sem banda, entrada manual, ou a Strava recusou o pedido.
          // Fica como está: o ecrã mostra os baldes dela, ditos pelo nome.
          semBatimentos++;
          console.log(`  ${quando} ${atividade.name ?? ""} — sem batimentos segundo a segundo`);
          continue;
        }

        await prisma.activity.update({
          where: { id: atividade.id },
          data: { hrHistogram: histograma },
        });
        escritas++;
        const segundos = Object.values(histograma).reduce((a, b) => a + b, 0);
        console.log(`  ${quando} ${atividade.name ?? ""} — ${Math.round(segundos / 60)} min`);
      } catch (err) {
        falhadas++;
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`  ${quando} ${atividade.name ?? ""} — falhou: ${msg}`);
        if (/429|rate limit/i.test(msg)) {
          console.error("  A Strava cortou por excesso de pedidos. Paro aqui; corre outra vez daqui a 15 minutos.");
          return;
        }
      }

      await dorme(ESPERA_MS);
    }
  }

  console.log(
    `\n${escritas} escrita(s), ${semBatimentos} sem batimentos, ${falhadas} falhada(s).`
  );
}

main()
  .catch(err => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
