import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer as criarServidorHttp, request as requisitar, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type PreviewServer, preview, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { rotaDoAuthPermitida } from "./vite.config.ts";

// o ambiente é o jsdom (o setup do web precisa do window): caminhos sem o `URL` global dele
const WEB = import.meta.dirname;
const RAIZ = `${join(WEB, "..", "..").replaceAll("\\", "/")}/`;
const CONFIG = join(WEB, "vite.config.ts");

/** Os caminhos que contornavam a lista negra (Ruling C3): o Kong local os leva ao admin. */
const CONTORNOS = [
  "/auth/v1/x%23/../admin/users",
  "/auth/v1/x%3F/../admin/users",
  "/auth/v1/a%2Fb/../admin/users",
];

test("rotaDoAuthPermitida só deixa passar do /auth/v1 as rotas do login, na grafia exata", () => {
  for (const url of [
    ...CONTORNOS,
    "/auth/v1/admin/users",
    "/auth/v1/admin",
    "/auth/v1/admin?x=1",
    "/auth/v1/invite",
    "/auth/v1/signup",
    "/auth/v1/ADMIN/users",
    "/auth/v1//admin/users",
    "/auth/v1/./admin/users",
    "/auth/v1/token/../admin/users",
    "/auth/v1/token/%2e%2e/admin/users",
    "/auth/v1/token%2F..%2Fadmin/users",
    "/auth/v1/token\\..\\admin",
    "/auth/v1/%61dmin/users",
    "/auth/v1/%2561dmin/users",
    "/auth/v1%2Fadmin/users",
    "/auth/v1/token%23",
    "/auth/v1/token/",
    "/auth/v1/TOKEN",
    "/auth/v1",
    "/auth/v1x",
    "/auth/v1/%E0%A4%A",
  ])
    expect(rotaDoAuthPermitida(url), url).toBe(false);
  for (const url of [
    "/auth/v1/token?grant_type=password",
    "/auth/v1/token?grant_type=refresh_token",
    "/auth/v1/user",
    "/auth/v1/logout?scope=local",
    "/auth/v1/settings",
    "/api/jogos",
    "/mesa",
    "/authk",
    // fora do prefixo do proxy: vai para o app, não para o Auth (conferido abaixo)
    "/auth//v1/admin/users",
    undefined,
  ])
    expect(rotaDoAuthPermitida(url), String(url)).toBe(true);
});

/** Pelo `http.request`: o `fetch` normaliza o `..` antes de mandar. */
function pedirCru(endereco: string, caminho: string): Promise<number> {
  const { hostname, port } = new URL(endereco);
  return new Promise((pronto, falha) => {
    const pedido = requisitar(
      { host: hostname, port, path: caminho, method: "POST" },
      (resposta) => {
        resposta.resume();
        resposta.on("end", () => pronto(resposta.statusCode ?? 0));
      },
    );
    pedido.on("error", falha);
    pedido.end();
  });
}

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

  test("dev e preview: fora das rotas do login, o /auth/v1 é 403 e não chega ao Auth; o login chega", async () => {
    for (const endereco of [enderecoDev, enderecoPrevia]) {
      caminhosNoAuth.length = 0;
      for (const caminho of [
        ...CONTORNOS,
        "/auth/v1/admin/users",
        "/auth/v1/%61dmin/users",
        "/auth/v1/invite",
      ])
        expect(await pedirCru(endereco, caminho), `${endereco}${caminho}`).toBe(403);
      await pedirCru(endereco, "/auth//v1/admin/users");
      expect(caminhosNoAuth).toEqual([]);
      for (const caminho of ["/auth/v1/token?grant_type=password", "/auth/v1/logout?scope=local"])
        expect(await pedirCru(endereco, caminho), `${endereco}${caminho}`).toBe(200);
      const login = await fetch(`${endereco}/auth/v1/settings`);
      expect(login.status).toBe(200);
      expect(caminhosNoAuth).toEqual([
        "/auth/v1/token?grant_type=password",
        "/auth/v1/logout?scope=local",
        "/auth/v1/settings",
      ]);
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
