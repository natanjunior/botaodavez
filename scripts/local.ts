/**
 * Ambiente local de um comando (spec R1 §7.1): Docker, Supabase local, os dois `.env`, a conta de
 * organizador, servidor e web no ar, com a web aberta pelo IP da rede para o celular.
 *
 * `node scripts/local.ts` sobe tudo; `--build` troca o `vite dev` pelo build + `vite preview`;
 * `node scripts/local.ts parar` derruba os processos e o Supabase.
 *
 * Nenhum segredo vai para o terminal: a saída do Supabase passa por `linhaSemSegredo` e dos `.env`
 * só os nomes das variáveis são impressos.
 */
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { type NetworkInterfaceInfo, networkInterfaces } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

export const CABECALHO_GERADO = "# gerado por pnpm local";
export const NOME_REGRA_FIREWALL = "Botao da Vez 5173";

export type StatusSupabase = {
  API_URL: string;
  DB_URL: string;
  ANON_KEY: string;
  SERVICE_ROLE_KEY: string;
};

export type Processos = { servidor: number; web: number; iniciadoEm: string };

const CHAVES_STATUS = ["API_URL", "DB_URL", "ANON_KEY", "SERVICE_ROLE_KEY"] as const;

/** Os mesmos campos do `supabase:env` da raiz, com os nomes que `lerStatus` espera. */
const COMANDO_STATUS =
  "supabase status -o env --override-name api.url=API_URL --override-name db.url=DB_URL " +
  "--override-name auth.anon_key=ANON_KEY --override-name auth.service_role_key=SERVICE_ROLE_KEY";

const PORTA_SERVIDOR = 8787;
const PORTA_WEB = 5173;

/** Linhas `CHAVE="valor"` do `supabase status -o env` com os `--override-name` acima; null se faltar alguma. */
export function lerStatus(saida: string): StatusSupabase | null {
  const valores = new Map<string, string>();
  for (const bruta of saida.split("\n")) {
    const casou = /^([A-Z_]+)=(.*)$/.exec(bruta.trim());
    if (casou?.[1] === undefined || casou[2] === undefined) continue;
    valores.set(casou[1], casou[2].replace(/^"(.*)"$/, "$1"));
  }
  const status: Partial<StatusSupabase> = {};
  for (const chave of CHAVES_STATUS) {
    const valor = valores.get(chave);
    if (valor === undefined || valor === "") return null;
    status[chave] = valor;
  }
  return status as StatusSupabase;
}

const INTERFACE_VIRTUAL = /vEthernet|WSL|Docker|VirtualBox|VMware|Hyper-V/i;

function ipPrivado(ip: string): boolean {
  const partes = ip.split(".").map(Number);
  const [a, b] = partes;
  if (partes.length !== 4 || a === undefined || b === undefined) return false;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/** Primeiro IPv4 privado (10/8, 172.16/12, 192.168/16) não interno de interface cujo nome não casa /vEthernet|WSL|Docker|VirtualBox|VMware|Hyper-V/i; `forcado` (BDV_IP) ganha. */
export function escolherIp(
  redes: NodeJS.Dict<NetworkInterfaceInfo[]>,
  forcado?: string,
): string | null {
  if (forcado !== undefined && forcado.trim() !== "") return forcado.trim();
  for (const [nome, enderecos] of Object.entries(redes)) {
    if (INTERFACE_VIRTUAL.test(nome) || enderecos === undefined) continue;
    for (const endereco of enderecos) {
      if (endereco.family === "IPv4" && !endereco.internal && ipPrivado(endereco.address))
        return endereco.address;
    }
  }
  return null;
}

export function montarEnvServidor(s: StatusSupabase, ip: string | null): string {
  const origens = [`http://localhost:${PORTA_WEB}`, `http://127.0.0.1:${PORTA_WEB}`];
  if (ip !== null) origens.push(`http://${ip}:${PORTA_WEB}`);
  return [
    CABECALHO_GERADO,
    `PORTA=${PORTA_SERVIDOR}`,
    `URL_BANCO=${s.DB_URL}`,
    `URL_SUPABASE=${s.API_URL}`,
    `ORIGENS=${origens.join(",")}`,
    `URL_WEB=http://${ip ?? "localhost"}:${PORTA_WEB}`,
    "",
  ].join("\n");
}

export function montarEnvWeb(s: StatusSupabase): string {
  return [
    CABECALHO_GERADO,
    // vazios: a própria origem da página, pelo proxy do Vite (`/api`, `/ws`, `/auth/v1`)
    "VITE_URL_SERVIDOR=",
    "VITE_URL_SUPABASE=",
    `VITE_CHAVE_PUBLICA_SUPABASE=${s.ANON_KEY}`,
    "",
  ].join("\n");
}

export function foiGerado(conteudo: string): boolean {
  return conteudo.split("\n")[0]?.trim() === CABECALHO_GERADO;
}

/** Só os nomes, para o log: nunca os valores. */
export function nomesDasVariaveis(conteudo: string): string[] {
  const nomes: string[] = [];
  for (const bruta of conteudo.split("\n")) {
    const linha = bruta.trim();
    if (linha === "" || linha.startsWith("#")) continue;
    const igual = linha.indexOf("=");
    if (igual > 0) nomes.push(linha.slice(0, igual).trim());
  }
  return nomes;
}

export function regraDoFirewall(codigoSaida: number, saida: string): "presente" | "ausente" {
  return codigoSaida === 0 && saida.includes(NOME_REGRA_FIREWALL) ? "presente" : "ausente";
}

export function comandoFirewall(): string {
  return `netsh advfirewall firewall add rule name="${NOME_REGRA_FIREWALL}" dir=in action=allow protocol=TCP localport=${PORTA_WEB} profile=private`;
}

export function resultadoCriarConta(status: number, corpo: unknown): "criada" | "existe" | "erro" {
  if (status === 200 || status === 201) return "criada";
  if (status === 422 && typeof corpo === "object" && corpo !== null) {
    const { error_code, code } = corpo as { error_code?: unknown; code?: unknown };
    if (error_code === "email_exists" || code === "email_exists") return "existe";
  }
  return "erro";
}

const SEGREDO =
  /eyJ[A-Za-z0-9_-]{10,}|sb_(secret|publishable)_|postgres(ql)?:\/\/|key|secret|jwt|"d"\s*:/i;

/** Uma linha da saída do `supabase start`/`supabase gen signing-key`: null se ela tem chave, JWT, URL do banco ou segredo; senão a própria linha. */
export function linhaSemSegredo(linha: string): string | null {
  return SEGREDO.test(linha) ? null : linha;
}

/** Erros do `listen` num host que não existe nesta máquina (sem IPv6, p.ex.): ninguém escuta ali. */
const HOST_INEXISTENTE = new Set(["EADDRNOTAVAIL", "EAFNOSUPPORT"]);

/**
 * O resultado de cada `listen` de teste (null = passou; senão o `code` do erro), sem host, em
 * 0.0.0.0, em 127.0.0.1 e em ::1. No Windows o `listen` sem host passa mesmo com outro programa
 * escutando só num deles: a porta só está livre se nenhum deu erro de ocupada.
 */
export function portaLivrePelosCodigos(codigos: readonly (string | null)[]): boolean {
  return codigos.every((codigo) => codigo === null || HOST_INEXISTENTE.has(codigo));
}

/**
 * O PID de `.local/processos.json` ainda é o processo que o `pnpm local` subiu? Só se ele começou
 * pouco antes do `iniciadoEm` (gravado logo depois do spawn). Um PID reusado depois de a janela
 * fechar ou de um reboot começou depois; sem a hora de início (processo morto), não é.
 */
export function mesmoProcesso(inicio: Date | null, iniciadoEm: string): boolean {
  const registrado = Date.parse(iniciadoEm);
  if (inicio === null || Number.isNaN(inicio.getTime()) || Number.isNaN(registrado)) return false;
  const diferenca = inicio.getTime() - registrado;
  return diferenca >= -60_000 && diferenca <= 5_000;
}

/**
 * O ambiente dos processos filhos sem as `VITE_*`: uma que já esteja no terminal (a chave falsa
 * do e2e, p.ex.) ganharia do `packages/web/.env.local` gerado, no dev e no build.
 */
export function ambienteSemVite(ambiente: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(ambiente).filter(([nome]) => !nome.startsWith("VITE_")));
}

/** A senha da conta local: a do ambiente (`BDV_SENHA_LOCAL`), a do arquivo ou uma gerada agora. */
export function senhaDaConta(
  doAmbiente: string | undefined,
  doArquivo: string | undefined,
  gerar: () => string,
): { senha: string; gerada: boolean } {
  if (doAmbiente) return { senha: doAmbiente, gerada: false };
  if (doArquivo) return { senha: doArquivo, gerada: false };
  return { senha: gerar(), gerada: true };
}

// ---------------------------------------------------------------------------------------------
// Daqui para baixo, só o `main`: efeitos (processos, arquivos, rede).

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const NO_WINDOWS = process.platform === "win32";
const CAMINHO_PROCESSOS = join(RAIZ, ".local", "processos.json");
const NOME_CONTA = ".env.conta-local";
const CAMINHO_CONTA = join(RAIZ, NOME_CONTA);
const EMAIL_PADRAO = "organizador@local.test";
/**
 * O app só usa banco e Auth (pelo gateway): o resto fica desligado. Os nomes são os que o
 * `supabase start -x` da CLI 2.x aceita (a lista do CI usa nomes antigos, que ela só avisa e ignora).
 * O `postgrest` fica: sem ele o `supabase status` não traz o API_URL.
 */
const SERVICOS_FORA =
  "realtime,storage-api,imgproxy,studio,edge-runtime,logflare,vector,postgres-meta,mailpit,supavisor";

function passo(numero: number, texto: string): void {
  console.log(`[${numero}/10] ${texto}`);
}

/** Roda e guarda a saída em memória (nada vai para o terminal). */
function executar(comando: string): { codigo: number; saida: string } {
  const r = spawnSync(comando, { cwd: RAIZ, shell: true, encoding: "utf8" });
  return { codigo: r.status ?? 1, saida: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

/** Roda com o stdout linha a linha por `linhaSemSegredo`; o stderr vai direto. */
function executarFiltrado(comando: string): Promise<number> {
  return new Promise((resolver) => {
    const filho = spawn(comando, { cwd: RAIZ, shell: true, stdio: ["ignore", "pipe", "inherit"] });
    if (filho.stdout !== null)
      createInterface({ input: filho.stdout }).on("line", (linha) => {
        const limpa = linhaSemSegredo(linha);
        if (limpa !== null) console.log(`  ${limpa}`);
      });
    filho.on("error", () => resolver(1));
    filho.on("close", (codigo) => resolver(codigo ?? 1));
  });
}

function falhar(mensagem: string): never {
  console.error(mensagem);
  process.exit(1);
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function garantirDocker(): Promise<void> {
  if (executar("docker info").codigo === 0) return passo(1, "Docker: de pé.");
  if (!NO_WINDOWS) falhar("Abra o Docker Desktop e rode `pnpm local` de novo.");
  const executavel = "C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe";
  if (existsSync(executavel)) spawn(executavel, { detached: true, stdio: "ignore" }).unref();
  else
    spawn("powershell", ["-NoProfile", "-Command", "Start-Process 'Docker Desktop'"], {
      detached: true,
      stdio: "ignore",
    }).unref();
  console.log("[1/10] Docker: abrindo o Docker Desktop (até 120 s)...");
  const limite = Date.now() + 120_000;
  while (Date.now() < limite) {
    await esperar(3000);
    if (executar("docker info").codigo === 0) return passo(1, "Docker: de pé.");
  }
  falhar("Abra o Docker Desktop e rode `pnpm local` de novo.");
}

async function garantirChaves(): Promise<void> {
  const caminho = join(RAIZ, "supabase", "signing_keys.json");
  const conteudo = existsSync(caminho) ? readFileSync(caminho, "utf8").trim() : "";
  if (conteudo !== "" && conteudo !== "[]") return passo(2, "Chaves ES256: já existem.");
  // o mesmo que `pnpm supabase:chaves`, com a saída filtrada (a chave privada não vai à tela)
  writeFileSync(caminho, "[]");
  const codigo = await executarFiltrado("supabase gen signing-key --algorithm ES256 --yes");
  if (codigo !== 0) falhar("Não consegui gerar as chaves ES256 (`pnpm supabase:chaves`).");
  passo(2, "Chaves ES256: geradas em supabase/signing_keys.json.");
}

async function garantirSupabase(): Promise<StatusSupabase> {
  const lido = executar(COMANDO_STATUS);
  let status = lido.codigo === 0 ? lerStatus(lido.saida) : null;
  if (status === null) {
    console.log("[3/10] Supabase: subindo o local...");
    if ((await executarFiltrado(`supabase start -x ${SERVICOS_FORA}`)) !== 0)
      falhar("O `supabase start` falhou: veja a mensagem acima.");
    const depois = executar(COMANDO_STATUS);
    status = depois.codigo === 0 ? lerStatus(depois.saida) : null;
    if (status === null) falhar("O Supabase subiu, mas o `supabase status` não respondeu.");
  }
  if ((await executarFiltrado("supabase migration up --local")) !== 0)
    falhar("O `supabase migration up --local` falhou: veja a mensagem acima.");
  passo(3, "Supabase: de pé e com as migrações em dia.");
  return status;
}

function escolherIpDaRede(): string | null {
  const ip = escolherIp(networkInterfaces(), process.env.BDV_IP);
  if (ip === null)
    passo(4, "IP da rede: nenhum IPv4 privado; segue só com localhost (BDV_IP troca a escolha).");
  else passo(4, `IP da rede: ${ip}${process.env.BDV_IP ? " (do BDV_IP)" : ""}.`);
  return ip;
}

function escreverEnv(relativo: string, conteudo: string): string {
  const caminho = join(RAIZ, relativo);
  let copia = "";
  if (existsSync(caminho) && !foiGerado(readFileSync(caminho, "utf8"))) {
    copyFileSync(caminho, `${caminho}.bak`);
    copia = ` (o anterior, escrito à mão, ficou em ${relativo}.bak)`;
  }
  writeFileSync(caminho, conteudo);
  return `${relativo}: ${nomesDasVariaveis(conteudo).join(", ")}${copia}`;
}

function lerConta(): Map<string, string> {
  const valores = new Map<string, string>();
  if (!existsSync(CAMINHO_CONTA)) return valores;
  for (const linha of readFileSync(CAMINHO_CONTA, "utf8").split("\n")) {
    const igual = linha.indexOf("=");
    if (igual > 0) valores.set(linha.slice(0, igual).trim(), linha.slice(igual + 1).trim());
  }
  return valores;
}

async function garantirConta(s: StatusSupabase): Promise<void> {
  const guardada = lerConta();
  const email = process.env.BDV_EMAIL_LOCAL || guardada.get("BDV_EMAIL_LOCAL") || EMAIL_PADRAO;
  const { senha, gerada } = senhaDaConta(
    process.env.BDV_SENHA_LOCAL,
    guardada.get("BDV_SENHA_LOCAL"),
    () => randomBytes(18).toString("base64url"),
  );
  // um .env.conta-local escrito à mão (sem o cabeçalho) vira .bak antes de ser reescrito
  if (guardada.get("BDV_EMAIL_LOCAL") !== email || guardada.get("BDV_SENHA_LOCAL") !== senha)
    escreverEnv(
      NOME_CONTA,
      `${CABECALHO_GERADO}\nBDV_EMAIL_LOCAL=${email}\nBDV_SENHA_LOCAL=${senha}\n`,
    );

  let resposta: Response;
  try {
    resposta = await fetch(`${s.API_URL}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        apikey: s.SERVICE_ROLE_KEY,
        authorization: `Bearer ${s.SERVICE_ROLE_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ email, password: senha, email_confirm: true }),
    });
  } catch {
    return passo(6, `Conta: o Auth local não respondeu; a conta ${email} não foi conferida.`);
  }
  const corpo: unknown = await resposta.json().catch(() => null);
  const resultado = resultadoCriarConta(resposta.status, corpo);
  if (resultado === "criada") passo(6, `Conta: ${email} criada; senha em .env.conta-local.`);
  else if (resultado === "existe")
    passo(
      6,
      `Conta: ${email} já existe; senha em .env.conta-local` +
        (gerada ? " (gerada agora: se não entrar, apague a conta no Supabase local)." : "."),
    );
  else passo(6, `Conta: não consegui criar ${email} (HTTP ${resposta.status}).`);
}

/** Um `listen` de teste: null se passou, senão o `code` do erro. */
function tentarEscutar(porta: number, host: string | undefined): Promise<string | null> {
  return new Promise((resolver) => {
    const servidor = createServer();
    servidor.once("error", (erro: NodeJS.ErrnoException) => resolver(erro.code ?? "ERRO"));
    servidor.once("listening", () => servidor.close(() => resolver(null)));
    if (host === undefined) servidor.listen(porta);
    else servidor.listen(porta, host);
  });
}

/**
 * Sem host, em 0.0.0.0, em 127.0.0.1 e em ::1, um de cada vez (ver `portaLivrePelosCodigos`): no
 * Windows, um ouvinte só em 0.0.0.0 deixa passar os outros três.
 */
async function portaLivre(porta: number): Promise<boolean> {
  const codigos: (string | null)[] = [];
  for (const host of [undefined, "0.0.0.0", "127.0.0.1", "::1"]) {
    codigos.push(await tentarEscutar(porta, host));
    if (!portaLivrePelosCodigos(codigos)) return false;
  }
  return true;
}

function lerProcessos(): Processos | null {
  if (!existsSync(CAMINHO_PROCESSOS)) return null;
  try {
    return JSON.parse(readFileSync(CAMINHO_PROCESSOS, "utf8")) as Processos;
  } catch {
    return null;
  }
}

function vivo(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function conferirPortas(): Promise<void> {
  const ocupadas: number[] = [];
  for (const porta of [PORTA_SERVIDOR, PORTA_WEB])
    if (!(await portaLivre(porta))) ocupadas.push(porta);
  if (ocupadas.length === 0) return passo(7, `Portas: ${PORTA_SERVIDOR} e ${PORTA_WEB} livres.`);
  const anterior = lerProcessos();
  if (anterior !== null && (vivo(anterior.servidor) || vivo(anterior.web)))
    falhar(
      `Portas ${ocupadas.join(" e ")} ocupadas por uma execução anterior: rode \`pnpm local:parar\`.`,
    );
  falhar(`Portas ${ocupadas.join(" e ")} ocupadas por outro programa: feche-o e rode de novo.`);
}

function conferirFirewall(): void {
  if (!NO_WINDOWS) {
    passo(8, "Firewall: fora do Windows, nada a conferir.");
    return;
  }
  const { codigo, saida } = executar(
    `netsh advfirewall firewall show rule name="${NOME_REGRA_FIREWALL}"`,
  );
  if (regraDoFirewall(codigo, saida) === "presente") {
    passo(8, `Firewall: a regra "${NOME_REGRA_FIREWALL}" existe.`);
    return;
  }
  passo(8, `Firewall: a regra "${NOME_REGRA_FIREWALL}" não existe (se o celular já abre, ignore).`);
  console.log("  Para liberar a porta 5173, num terminal de administrador:");
  console.log(`  ${comandoFirewall()}`);
  console.log("  E marque a rede Wi-Fi como Privada nas configurações do Windows.");
}

function subir(comando: string, prefixo: string): ChildProcess {
  const filho = spawn(comando, {
    cwd: RAIZ,
    shell: true,
    env: ambienteSemVite(process.env),
    stdio: ["ignore", "pipe", "pipe"],
    // fora do Windows, um grupo de processos próprio, para derrubar a árvore com kill(-pid)
    detached: !NO_WINDOWS,
  });
  for (const fluxo of [filho.stdout, filho.stderr])
    if (fluxo !== null)
      createInterface({ input: fluxo }).on("line", (linha) => console.log(`[${prefixo}] ${linha}`));
  return filho;
}

function derrubar(pid: number): void {
  if (!vivo(pid)) return;
  try {
    if (NO_WINDOWS) spawnSync("taskkill", ["/T", "/F", "/PID", String(pid)], { stdio: "ignore" });
    else process.kill(-pid, "SIGTERM");
  } catch {
    // já tinha saído
  }
}

async function principal(construir: boolean): Promise<void> {
  await garantirDocker();
  await garantirChaves();
  const status = await garantirSupabase();
  const ip = escolherIpDaRede();
  const servidor = escreverEnv(".env.servidor", montarEnvServidor(status, ip));
  const web = escreverEnv(join("packages", "web", ".env.local"), montarEnvWeb(status));
  passo(5, `Arquivos .env gerados: ${servidor}; ${web}.`);
  await garantirConta(status);
  await conferirPortas();
  conferirFirewall();

  if (construir) {
    console.log("[9/10] Web: build...");
    const r = spawnSync("pnpm --filter @bdv/web build", {
      cwd: RAIZ,
      shell: true,
      env: ambienteSemVite(process.env),
      stdio: "inherit",
    });
    if (r.status !== 0) falhar("O build do web falhou: veja a mensagem acima.");
  }
  const filhoServidor = subir("pnpm --filter @bdv/server dev", "servidor");
  const filhoWeb = subir(
    construir
      ? `pnpm --filter @bdv/web preview --host --port ${PORTA_WEB} --strictPort`
      : `pnpm --filter @bdv/web dev --host --port ${PORTA_WEB} --strictPort`,
    "web",
  );
  const processos: Processos = {
    servidor: filhoServidor.pid ?? 0,
    web: filhoWeb.pid ?? 0,
    iniciadoEm: new Date().toISOString(),
  };
  mkdirSync(join(RAIZ, ".local"), { recursive: true });
  writeFileSync(CAMINHO_PROCESSOS, `${JSON.stringify(processos, null, 2)}\n`);
  passo(
    9,
    `Servidor e web no ar (${construir ? "build + vite preview" : "vite dev"}); PIDs em .local/processos.json.`,
  );

  const { renderUnicodeCompact } = await import("uqr");
  const celular = `http://${ip ?? "localhost"}:${PORTA_WEB}`;
  passo(10, "Endereços:");
  console.log(`  Mesa: http://localhost:${PORTA_WEB}/mesa`);
  console.log(`  Celular na mesma rede: ${celular}`);
  console.log(renderUnicodeCompact(celular));
  console.log(
    "  Pelo IP não há HTTPS: sem service worker, INSTALAR, Wake Lock e área de transferência.",
  );
  console.log(
    "  Os testes de integração apagam os jogos locais: não rode `pnpm test:integracao` enquanto estiver testando.",
  );
  console.log(
    "  Ctrl+C derruba servidor e web; o Supabase fica de pé (`pnpm local:parar` para tudo).",
  );

  let saindo = false;
  const encerrar = (codigo: number) => {
    if (saindo) return;
    saindo = true;
    derrubar(processos.servidor);
    derrubar(processos.web);
    rmSync(CAMINHO_PROCESSOS, { force: true });
    process.exit(codigo);
  };
  process.on("SIGINT", () => encerrar(0));
  process.on("SIGTERM", () => encerrar(0));
  for (const [filho, nome] of [
    [filhoServidor, "servidor"],
    [filhoWeb, "web"],
  ] as const)
    filho.on("exit", (codigo) => {
      if (saindo) return;
      console.error(`[${nome}] saiu (código ${codigo ?? "?"}); derrubando o resto.`);
      encerrar(1);
    });
}

/** A hora de início do processo, pelo sistema; null se ele não existe (ou não deu para ler). */
function inicioDoProcesso(pid: number): Date | null {
  const r = NO_WINDOWS
    ? spawnSync(
        "powershell",
        [
          "-NoProfile",
          "-Command",
          `(Get-Process -Id ${pid} -ErrorAction Stop).StartTime.ToUniversalTime().ToString('o')`,
        ],
        { encoding: "utf8" },
      )
    : spawnSync("ps", ["-o", "lstart=", "-p", String(pid)], {
        encoding: "utf8",
        env: { ...process.env, LC_ALL: "C" },
      });
  if (r.status !== 0 || typeof r.stdout !== "string" || r.stdout.trim() === "") return null;
  const data = new Date(r.stdout.trim());
  return Number.isNaN(data.getTime()) ? null : data;
}

async function parar(): Promise<void> {
  const processos = lerProcessos();
  if (processos !== null) {
    for (const [nome, pid] of [
      ["servidor", processos.servidor],
      ["web", processos.web],
    ] as const) {
      if (!vivo(pid)) console.log(`${nome}: já tinha saído.`);
      else if (!mesmoProcesso(inicioDoProcesso(pid), processos.iniciadoEm))
        console.log(`${nome}: o PID ${pid} agora é de outro programa; não derrubei.`);
      else {
        derrubar(pid);
        console.log(`${nome}: derrubado.`);
      }
    }
  } else console.log("Servidor e web: nada registrado em .local/processos.json.");
  rmSync(CAMINHO_PROCESSOS, { force: true });
  if ((await executarFiltrado("supabase stop")) !== 0) falhar("O `supabase stop` falhou.");
  console.log("Supabase: parado (os dados ficam no volume do Docker).");
}

if (import.meta.main) {
  const argumentos = process.argv.slice(2);
  if (argumentos[0] === "parar") await parar();
  else await principal(argumentos.includes("--build"));
}
