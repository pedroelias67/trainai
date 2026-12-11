// Reading a backup file back, and putting one athlete's data back in place.
//
// Deliberately NOT a whole-database restore. The JSON file has no schema and no
// credentials, so replacing everything from it would leave a platform that
// works but asks every athlete to reconnect — a worse outcome than the problem
// it was reaching for. For the real disaster there is pg_restore and the
// encrypted dump from scripts/backup-db.sh, which carry both.
//
// What this does is the case that actually happens: one athlete's plan was
// deleted, or a week was overwritten, and yesterday's copy has it. Everything
// here is scoped to one athleteId, runs in a transaction, and never writes a
// credential field — the file holds nulls there, and writing those nulls over a
// live token would disconnect the athlete the restore was meant to help.

import { prisma } from "@/lib/prisma";
import { REDACTED, TABLE_ORDER } from "@/lib/backup";

export type ParsedBackup = {
  formatVersion: number;
  takenAt: string;
  counts: Record<string, number>;
  tables: Record<string, Record<string, unknown>[]>;
};

export type BackupSummary = {
  takenAt: string;
  formatVersion: number;
  totalRows: number;
  counts: Record<string, number>;
  /** Who is in the file, so an admin picks a person rather than an id. */
  athletes: Array<{
    athleteId: string;
    name: string | null;
    email: string | null;
    plans: number;
    sessions: number;
    activities: number;
  }>;
  /** Tables in the file that this version does not know how to restore. */
  unknownTables: string[];
};

/** Tables that belong to one athlete, in insertion order. */
export const ATHLETE_TABLES = [
  "Event", "Shoe", "Activity", "TrainingPlan", "TrainingWeek", "TrainingSession",
  "GarminDay", "WellnessLog", "WeeklyReport", "PersonalRecord", "NutritionPlan",
] as const;

/**
 * How each athlete-owned table is reached from an athlete id.
 *
 * Most hang off `athleteId`. Two do not: a week belongs to a plan and a session
 * belongs to a week, so they are found through their parents. Getting this
 * wrong in the delete step would either leave orphans behind or delete another
 * athlete's rows, so it is written out rather than inferred.
 */
const VIA: Record<string, "athleteId" | "plan" | "week"> = {
  Event: "athleteId",
  Shoe: "athleteId",
  Activity: "athleteId",
  TrainingPlan: "athleteId",
  TrainingWeek: "plan",
  TrainingSession: "week",
  GarminDay: "athleteId",
  WellnessLog: "athleteId",
  WeeklyReport: "athleteId",
  PersonalRecord: "athleteId",
  NutritionPlan: "athleteId",
};

/** Parses and validates a file, refusing anything it does not recognise. */
export function parseBackup(texto: string): ParsedBackup {
  let cru: unknown;
  try {
    cru = JSON.parse(texto);
  } catch {
    return erro("O ficheiro não é JSON válido.");
  }
  if (!cru || typeof cru !== "object") return erro("O ficheiro não tem a forma de uma cópia.");

  const b = cru as Partial<ParsedBackup>;
  if (b.formatVersion !== 1) {
    return erro(`Versão de formato ${String(b.formatVersion)} não suportada (esperada 1).`);
  }
  if (!b.tables || typeof b.tables !== "object") return erro("A cópia não tem tabelas.");
  if (typeof b.takenAt !== "string" || Number.isNaN(Date.parse(b.takenAt))) {
    return erro("A cópia não diz quando foi feita.");
  }

  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const [nome, linhas] of Object.entries(b.tables)) {
    if (!Array.isArray(linhas)) return erro(`A tabela ${nome} não é uma lista.`);
    tables[nome] = linhas as Record<string, unknown>[];
  }

  return { formatVersion: 1, takenAt: b.takenAt, counts: b.counts ?? {}, tables };
}

function erro(mensagem: string): never {
  throw new Error(mensagem);
}

/** What is in the file, for a screen — reads only, writes nothing. */
export function summariseBackup(b: ParsedBackup): BackupSummary {
  const users = new Map(
    (b.tables.User ?? []).map(u => [String(u.id), u as { name?: string; email?: string }])
  );

  const porAtleta = (tabela: string, athleteId: string) =>
    (b.tables[tabela] ?? []).filter(r => r.athleteId === athleteId).length;

  const athletes = (b.tables.Athlete ?? []).map(a => {
    const id = String(a.id);
    const u = users.get(String(a.userId));
    const planos = (b.tables.TrainingPlan ?? []).filter(p => p.athleteId === id);
    const planoIds = new Set(planos.map(p => String(p.id)));
    const semanaIds = new Set(
      (b.tables.TrainingWeek ?? [])
        .filter(w => planoIds.has(String(w.planId)))
        .map(w => String(w.id))
    );
    return {
      athleteId: id,
      name: u?.name ?? null,
      email: u?.email ?? null,
      plans: planos.length,
      sessions: (b.tables.TrainingSession ?? []).filter(s => semanaIds.has(String(s.weekId))).length,
      activities: porAtleta("Activity", id),
    };
  });

  const counts: Record<string, number> = {};
  let totalRows = 0;
  for (const [nome, linhas] of Object.entries(b.tables)) {
    counts[nome] = linhas.length;
    totalRows += linhas.length;
  }

  return {
    takenAt: b.takenAt,
    formatVersion: b.formatVersion,
    totalRows,
    counts,
    athletes,
    unknownTables: Object.keys(b.tables).filter(t => !TABLE_ORDER.includes(t)),
  };
}

export type RestorePlan = {
  athleteId: string;
  name: string | null;
  takenAt: string;
  /** Per table: what is there now, and what the file would put there. */
  rows: Array<{ table: string; current: number; fromFile: number }>;
  totalToDelete: number;
  totalToInsert: number;
  warnings: string[];
};

/** Everything that belongs to one athlete in the file, in insertion order. */
function recortar(b: ParsedBackup, athleteId: string): Record<string, Record<string, unknown>[]> {
  const planoIds = new Set(
    (b.tables.TrainingPlan ?? []).filter(p => p.athleteId === athleteId).map(p => String(p.id))
  );
  const semanaIds = new Set(
    (b.tables.TrainingWeek ?? []).filter(w => planoIds.has(String(w.planId))).map(w => String(w.id))
  );

  const recorte: Record<string, Record<string, unknown>[]> = {};
  for (const tabela of ATHLETE_TABLES) {
    const linhas = b.tables[tabela] ?? [];
    recorte[tabela] =
      VIA[tabela] === "plan" ? linhas.filter(r => planoIds.has(String(r.planId)))
      : VIA[tabela] === "week" ? linhas.filter(r => semanaIds.has(String(r.weekId)))
      : linhas.filter(r => r.athleteId === athleteId);
  }
  return recorte;
}

/** Counts what a restore would do, touching nothing. Always run before writing. */
export async function planRestore(b: ParsedBackup, athleteId: string): Promise<RestorePlan> {
  const resumo = summariseBackup(b);
  const noFicheiro = resumo.athletes.find(a => a.athleteId === athleteId);
  if (!noFicheiro) throw new Error("Esse atleta não está nesta cópia.");

  const vivo = await prisma.athlete.findUnique({
    where: { id: athleteId },
    select: { id: true, user: { select: { email: true } } },
  });

  const recorte = recortar(b, athleteId);
  const warnings: string[] = [];
  if (!vivo) {
    warnings.push(
      "Este atleta já não existe na base de dados. A reposição recria os dados dele, mas não a " +
      "conta: cria-se a conta primeiro, ou usa-se o pg_restore."
    );
  }
  if (resumo.unknownTables.length > 0) {
    warnings.push(`A cópia tem tabelas que esta versão não conhece: ${resumo.unknownTables.join(", ")}.`);
  }
  const semCredenciais = Object.keys(REDACTED).join(", ");
  warnings.push(
    `As credenciais não estão na cópia (${semCredenciais}), por isso não são tocadas: as ligações ` +
    "ao Strava e ao Intervals.icu que existirem agora continuam como estão."
  );

  const rows: RestorePlan["rows"] = [];
  let totalToDelete = 0;
  let totalToInsert = 0;
  for (const tabela of ATHLETE_TABLES) {
    const atual = vivo ? await contarVivos(tabela, athleteId) : 0;
    const doFicheiro = recorte[tabela].length;
    rows.push({ table: tabela, current: atual, fromFile: doFicheiro });
    totalToDelete += atual;
    totalToInsert += doFicheiro;
  }

  return {
    athleteId,
    name: noFicheiro.name,
    takenAt: b.takenAt,
    rows,
    totalToDelete,
    totalToInsert,
    warnings,
  };
}

/** How many rows this athlete has now, per table. */
async function contarVivos(tabela: string, athleteId: string): Promise<number> {
  switch (tabela) {
    case "Event": return prisma.event.count({ where: { athleteId } });
    case "Shoe": return prisma.shoe.count({ where: { athleteId } });
    case "Activity": return prisma.activity.count({ where: { athleteId } });
    case "TrainingPlan": return prisma.trainingPlan.count({ where: { athleteId } });
    case "TrainingWeek": return prisma.trainingWeek.count({ where: { plan: { athleteId } } });
    case "TrainingSession": return prisma.trainingSession.count({ where: { week: { plan: { athleteId } } } });
    case "GarminDay": return prisma.garminDay.count({ where: { athleteId } });
    case "WellnessLog": return prisma.wellnessLog.count({ where: { athleteId } });
    case "WeeklyReport": return prisma.weeklyReport.count({ where: { athleteId } });
    case "PersonalRecord": return prisma.personalRecord.count({ where: { athleteId } });
    case "NutritionPlan": return prisma.nutritionPlan.count({ where: { athleteId } });
    default: return 0;
  }
}

export type RestoreResult = {
  athleteId: string;
  deleted: Record<string, number>;
  inserted: Record<string, number>;
  takenAt: string;
};

/**
 * Replaces one athlete's data with what the file holds.
 *
 * One transaction: either the athlete comes back whole or nothing moved. The
 * delete order is the insert order reversed, so no child outlives its parent
 * mid-way, and dates arrive as strings from JSON and have to be turned back
 * into Dates or Prisma rejects them.
 */
export async function restoreAthlete(
  b: ParsedBackup,
  athleteId: string
): Promise<RestoreResult> {
  const plano = await planRestore(b, athleteId);  // revalidates, and refuses early
  const recorte = recortar(b, athleteId);

  const deleted: Record<string, number> = {};
  const inserted: Record<string, number> = {};

  await prisma.$transaction(async tx => {
    for (const tabela of [...ATHLETE_TABLES].reverse()) {
      deleted[tabela] = await apagar(tx, tabela, athleteId);
    }
    for (const tabela of ATHLETE_TABLES) {
      const linhas = recorte[tabela].map(l => reviver(l, tabela));
      if (linhas.length === 0) { inserted[tabela] = 0; continue; }
      inserted[tabela] = await inserir(tx, tabela, linhas);
    }
  }, { timeout: 120_000 });

  return { athleteId, deleted, inserted, takenAt: plano.takenAt };
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function apagar(tx: Tx, tabela: string, athleteId: string): Promise<number> {
  const r = await (async () => {
    switch (tabela) {
      case "Event": return tx.event.deleteMany({ where: { athleteId } });
      case "Shoe": return tx.shoe.deleteMany({ where: { athleteId } });
      case "Activity": return tx.activity.deleteMany({ where: { athleteId } });
      case "TrainingPlan": return tx.trainingPlan.deleteMany({ where: { athleteId } });
      case "TrainingWeek": return tx.trainingWeek.deleteMany({ where: { plan: { athleteId } } });
      case "TrainingSession": return tx.trainingSession.deleteMany({ where: { week: { plan: { athleteId } } } });
      case "GarminDay": return tx.garminDay.deleteMany({ where: { athleteId } });
      case "WellnessLog": return tx.wellnessLog.deleteMany({ where: { athleteId } });
      case "WeeklyReport": return tx.weeklyReport.deleteMany({ where: { athleteId } });
      case "PersonalRecord": return tx.personalRecord.deleteMany({ where: { athleteId } });
      case "NutritionPlan": return tx.nutritionPlan.deleteMany({ where: { athleteId } });
      default: return { count: 0 };
    }
  })();
  return r.count;
}

async function inserir(tx: Tx, tabela: string, data: Record<string, unknown>[]): Promise<number> {
  const r = await (async () => {
    switch (tabela) {
      case "Event": return tx.event.createMany({ data: data as never });
      case "Shoe": return tx.shoe.createMany({ data: data as never });
      case "Activity": return tx.activity.createMany({ data: data as never });
      case "TrainingPlan": return tx.trainingPlan.createMany({ data: data as never });
      case "TrainingWeek": return tx.trainingWeek.createMany({ data: data as never });
      case "TrainingSession": return tx.trainingSession.createMany({ data: data as never });
      case "GarminDay": return tx.garminDay.createMany({ data: data as never });
      case "WellnessLog": return tx.wellnessLog.createMany({ data: data as never });
      case "WeeklyReport": return tx.weeklyReport.createMany({ data: data as never });
      case "PersonalRecord": return tx.personalRecord.createMany({ data: data as never });
      case "NutritionPlan": return tx.nutritionPlan.createMany({ data: data as never });
      default: return { count: 0 };
    }
  })();
  return r.count;
}

/** ISO strings from JSON are not Dates, and Prisma will not take them as such. */
const DATAS = /^(date|.*At|.*Date|startDate|endDate|fetchedAt)$/;

export function reviver(linha: Record<string, unknown>, tabela: string): Record<string, unknown> {
  const fora = new Set(REDACTED[tabela] ?? []);
  const saida: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(linha)) {
    // A credential field in the file is a null, and writing that null over a
    // working token would disconnect the athlete this restore is helping.
    if (fora.has(chave)) continue;
    if (typeof valor === "string" && DATAS.test(chave) && !Number.isNaN(Date.parse(valor))) {
      saida[chave] = new Date(valor);
      continue;
    }
    saida[chave] = valor;
  }
  return saida;
}
