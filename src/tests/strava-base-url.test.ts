import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { STRAVA_API, STRAVA_AUTH } from "@/lib/strava";

// A Strava muda o URL base para https://v3.api.strava.com no início de 2027,
// em data ainda por anunciar. Quando chegar a altura tem de bastar mexer em
// src/lib/strava.ts — e até aqui não bastava: três chamadas escreviam o
// endereço à mão. Um grep pela constante não as apanhava, e uma migração a
// meio não rebenta no build, rebenta em produção.

const RAIZ = join(__dirname, "..");
const PERMITIDO = new Set(["lib/strava.ts"]);

function ficheiros(dir: string, acc: string[] = []): string[] {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) { ficheiros(caminho, acc); continue; }
    if (/\.tsx?$/.test(nome) && !caminho.includes("/tests/")) acc.push(caminho);
  }
  return acc;
}

describe("o endereço da Strava mora num sítio só", () => {
  it("ninguém escreve o URL da API à mão", () => {
    const infratores: string[] = [];
    for (const f of ficheiros(RAIZ)) {
      const rel = f.slice(RAIZ.length + 1);
      if (PERMITIDO.has(rel)) continue;
      const texto = readFileSync(f, "utf8");
      // O /athletes/ é o perfil no site, não a API: esse não migra.
      if (/strava\.com\/(api|oauth)/.test(texto)) infratores.push(rel);
    }
    expect(infratores).toEqual([]);
  });

  it("as constantes continuam a apontar para o endereço actual", () => {
    // Até a Strava anunciar a data. Se isto falhar, foi migração — confirma
    // que os três sítios foram todos e que eles já disseram que está no ar.
    expect(STRAVA_API).toBe("https://www.strava.com/api/v3");
    expect(STRAVA_AUTH).toBe("https://www.strava.com/oauth");
  });
});
