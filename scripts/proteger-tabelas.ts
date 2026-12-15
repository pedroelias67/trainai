/**
 * Liga Row-Level Security a qualquer tabela do schema public que não a tenha.
 *
 * Porquê isto existe: o projeto não usa migrações, usa `prisma db push`. O
 * push cria a tabela e mais nada — não liga RLS. E o Supabase expõe o schema
 * public numa API REST onde os papéis `anon` e `authenticated` têm SELECT,
 * INSERT, UPDATE e DELETE em tudo. Uma tabela nova é, por omissão, uma tabela
 * aberta a quem tenha a anon key.
 *
 * Foi assim que BackupRun e BackupSetting ficaram de fora: chegaram depois de
 * alguém ter ligado RLS às outras dezasseis, à mão, uma vez.
 *
 * Ligar RLS sem políticas nenhumas é negar tudo a esses papéis. Não toca na
 * aplicação: o Prisma liga-se como `postgres`, que tem BYPASSRLS, por isso
 * nunca vê política nenhuma. As dezasseis tabelas que já estavam assim são a
 * prova — a aplicação lê-as e escreve-as todos os dias.
 *
 *   npx tsx@4 scripts/proteger-tabelas.ts          (lista e corrige)
 *   npx tsx@4 scripts/proteger-tabelas.ts --so-ver (lista, não mexe)
 *
 * Correr depois de cada `prisma db push` que crie tabelas.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const soVer = process.argv.includes("--so-ver");

type Tabela = { tabela: string; rls: boolean; politicas: bigint };

async function main() {
  const [quem] = await prisma.$queryRawUnsafe<Array<{ utilizador: string; bypassrls: boolean }>>(`
    SELECT current_user AS utilizador, r.rolbypassrls AS bypassrls
    FROM pg_roles r WHERE r.rolname = current_user
  `);
  if (!quem.bypassrls) {
    // Sem isto, ligar RLS sem políticas trancava a própria aplicação cá fora.
    console.error(
      `A ligação é feita como "${quem.utilizador}", que NÃO tem BYPASSRLS.\n` +
      `Ligar RLS sem políticas deixaria a aplicação sem acesso. Não mexi em nada.`,
    );
    process.exitCode = 1;
    return;
  }

  const tabelas = await prisma.$queryRawUnsafe<Tabela[]>(`
    SELECT c.relname AS tabela, c.relrowsecurity AS rls,
           (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid) AS politicas
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
    ORDER BY c.relname
  `);

  const abertas = tabelas.filter(t => !t.rls);
  console.log(`${tabelas.length} tabelas no schema public, ${abertas.length} sem RLS.`);

  if (abertas.length === 0) {
    console.log("Está tudo fechado.");
    return;
  }
  for (const t of abertas) console.log(`  aberta: ${t.tabela}`);

  if (soVer) {
    console.log("\n--so-ver: não mexi em nada.");
    process.exitCode = 1;
    return;
  }

  console.log();
  for (const t of abertas) {
    // O nome vem do catálogo do próprio Postgres, não de fora; aspas duplas
    // porque o Prisma cria as tabelas em maiúsculas.
    await prisma.$executeRawUnsafe(`ALTER TABLE "${t.tabela}" ENABLE ROW LEVEL SECURITY`);
    console.log(`  fechada: ${t.tabela}`);
  }

  const depois = await prisma.$queryRawUnsafe<Tabela[]>(`
    SELECT c.relname AS tabela, c.relrowsecurity AS rls, 0::bigint AS politicas
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
  `);
  console.log(depois.length === 0
    ? "\nConfirmado: nenhuma tabela do schema public ficou sem RLS."
    : `\nAinda sobram ${depois.length}: ${depois.map(t => t.tabela).join(", ")}`);
  if (depois.length > 0) process.exitCode = 1;
}

main().finally(() => prisma.$disconnect());
