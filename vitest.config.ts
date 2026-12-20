import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    setupFiles: ["./src/tests/setup.ts"],
    // Os worktrees de outras sessões vivem dentro do repositório, e os ficheiros
    // deles batem certo com o padrão por omissão. Pior do que o ruído: o alias
    // "@" abaixo aponta para ESTE src, por isso os testes de lá corriam contra
    // o código daqui e falhavam por isso. Vinte falhas que não eram de ninguém.
    exclude: ["**/node_modules/**", "**/dist/**", "**/.next/**", "**/.claude/worktrees/**"],
    coverage: {
      reporter: ["text", "html"],
      include: ["src/app/api/**", "src/lib/**"],
      exclude: ["src/lib/prisma.ts"],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
