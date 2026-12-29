import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer as criarServidorHttp, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type PreviewServer, preview, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { rotaDeAdminDoAuth } from "./vite.config.ts";

// o ambiente é o jsdom (o setup do web precisa do window): caminhos sem o `URL` global dele
const WEB = import.meta.dirname;
const RAIZ = `${join(WEB, "..", "..").replaceAll("\\", "/")}/`;
const CONFIG = join(WEB, "vite.config.ts");

test("rotaDeAdminDoAuth pega o admin do Auth em qualquer grafia e deixa o login passar", () => {
  for (const url of [
    "/auth/v1/admin/users",
    "/auth/v1/admin",
    "/auth/v1/admin?x=1",
    "/auth/v1/ADMIN/users",
    "/auth/v1//admin/users",
    "/auth//v1/admin/users",
    "/auth/v1/./admin/users",
    "/auth/v1/token/../admin/users",
    "/auth/v1/%61dmin/users",
    "/auth/v1/%2561dmin/users",
    "/auth/v1%2Fadmin/users",
    "/auth/v1/%E0%A4%A",
  ])
    expect(rotaDeAdminDoAuth(url), url).toBe(true);
  for (const url of [
    "/auth/v1/token?grant_type=password",
    "/auth/v1/user",
    "/auth/v1/logout",
    "/auth/v1/settings",
    "/auth/v1/administrar",
    "/api/jogos",
    "/mesa",
    undefined,
  ])
    expect(rotaDeAdminDoAuth(url), String(url)).toBe(false);
});

describe("com --host, o Vite não entrega o admin do Auth nem arquivos fora do web", () => {
  let auth: Server;
  const caminhosNoAuth: string[] = [];
  let dev: ViteDevServer;
  let previa: PreviewServer;
  let saida: string;
  let enderecoDev: string;
  let enderecoPrevia: string;
  const anterior = process.env.BDV_PROXY_AUTH;

  beforeAll(async () => {
    // um Auth falso, para ver o que o proxy repassa
    auth = criarServidorHttp((req, res) => {
      caminhosNoAuth.push(req.url ?? "");
      res.end("{}");
    });
    await new Promise<void>((pronto) => auth.listen(0, "127.0.0.1", pronto));
    process.env.BDV_PROXY_AUTH = `http://127.0.0.1:${(auth.address() as AddressInfo).port}`;

    dev = await createServer({
      configFile: CONFIG,
      root: WEB,
      logLevel: "silent",
      server: { host: "127.0.0.1", port: 0, hmr: false },
    });
    await dev.listen();
    const enderecoDoDev = dev.httpServer?.address() as AddressInfo | null | undefined;
    if (!enderecoDoDev) throw new Error("o Vite dev não abriu a porta");
    enderecoDev = `http://127.0.0.1:${enderecoDoDev.port}`;

    saida = mkdtempSync(join(tmpdir(), "bdv-previa-"));
    writeFileSync(join(saida, "index.html"), "<!doctype html><title>prévia</title>");
    previa = await preview({
      configFile: CONFIG,
      root: WEB,
      logLevel: "silent",
      build: { outDir: saida },
      preview: { host: "127.0.0.1", port: 0 },
    });
    enderecoPrevia = `http://127.0.0.1:${(previa.httpServer.address() as AddressInfo).port}`;
  }, 60_000);

  afterAll(async () => {
    await dev?.close();
    await new Promise<void>((pronto) =>
      previa ? previa.httpServer.close(() => pronto()) : pronto(),
    );
    await new Promise<void>((pronto) => auth.close(() => pronto()));
    if (saida) rmSync(saida, { recursive: true, force: true });
    if (anterior === undefined) delete process.env.BDV_PROXY_AUTH;
    else process.env.BDV_PROXY_AUTH = anterior;
  });

  test("dev e preview: /auth/v1/admin/** é 403 e não chega ao Auth; o resto do /auth/v1 chega", async () => {
    for (const endereco of [enderecoDev, enderecoPrevia]) {
      caminhosNoAuth.length = 0;
      for (const caminho of ["/auth/v1/admin/users", "/auth/v1/%61dmin/users"]) {
        const resposta = await fetch(`${endereco}${caminho}`, { method: "POST" });
        expect(resposta.status, `${endereco}${caminho}`).toBe(403);
      }
      expect(caminhosNoAuth).toEqual([]);
      const login = await fetch(`${endereco}/auth/v1/settings`);
      expect(login.status).toBe(200);
      expect(caminhosNoAuth).toEqual(["/auth/v1/settings"]);
    }
  });

  test("dev: /@fs/ nega o supabase/ (a chave de assinatura) e a raiz, e serve o domain", async () => {
    const negados = ["supabase/config.toml", "package.json", "pnpm-workspace.yaml"];
    if (existsSync(`${RAIZ}supabase/signing_keys.json`)) negados.push("supabase/signing_keys.json");
    for (const arquivo of negados) {
      const resposta = await fetch(`${enderecoDev}/@fs/${RAIZ}${arquivo}`);
      expect(resposta.status, arquivo).toBe(403);
    }
    const domain = await fetch(`${enderecoDev}/@fs/${RAIZ}packages/domain/src/index.ts`);
    expect(domain.status).toBe(200);
  });
});
