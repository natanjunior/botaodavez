/** Limites de taxa (baldes de fichas) e IP do cliente. Spec §6.9. */
import { isIP } from "node:net";

/** Uma ficha vale um minuto em ms: assim a reposição é conta de inteiros, sem arredondamento. */
const FICHA = 60_000;
/** Chave sem uso por este tempo sai do mapa. Todo balde padrão já estaria cheio de novo. */
const EXPIRA_MS = 10 * 60_000;

export class BaldeFichas {
  private readonly teto: number;
  private readonly porMinuto: number;
  private readonly agora: () => number;
  private credito: number;
  private reposto: number;

  constructor(capacidade: number, porMinuto: number, agora: () => number) {
    this.teto = capacidade * FICHA;
    this.porMinuto = porMinuto;
    this.agora = agora;
    this.credito = this.teto;
    this.reposto = agora();
  }

  /** Gasta uma ficha. `false` = limite estourado. */
  tirar(): boolean {
    this.repor();
    if (this.credito < FICHA) return false;
    this.credito -= FICHA;
    return true;
  }

  /** Devolve uma ficha tirada (reserva desfeita), sem passar da capacidade. */
  devolver(): void {
    this.repor();
    this.credito = Math.min(this.teto, this.credito + FICHA);
  }

  /** Quanto falta para haver uma ficha; 0 se já há. */
  esperaMs(): number {
    this.repor();
    return this.credito >= FICHA ? 0 : Math.ceil((FICHA - this.credito) / this.porMinuto);
  }

  private repor(): void {
    const instante = this.agora();
    const passou = Math.max(0, instante - this.reposto);
    this.credito = Math.min(this.teto, this.credito + passou * this.porMinuto);
    this.reposto = instante;
  }
}

export type ValorLimite = { capacidade: number; porMinuto: number };

export type ValoresLimites = {
  porSocket: ValorLimite;
  naoExiste: ValorLimite;
  pedirEntrada: ValorLimite;
  http: ValorLimite;
};

/** Numa festa os celulares saem pelo mesmo IP do roteador, por isso as rajadas são largas. */
export const LIMITES_PADRAO: ValoresLimites = {
  porSocket: { capacidade: 40, porMinuto: 20 * 60 },
  naoExiste: { capacidade: 20, porMinuto: 10 },
  pedirEntrada: { capacidade: 40, porMinuto: 10 },
  http: { capacidade: 120, porMinuto: 120 },
};

export type ChaveLimite =
  | `naoExiste:${string}`
  | `pedirEntrada:${string}:${string}`
  | `http:${string}`;

export type Limites = {
  naoExiste(ip: string): boolean;
  pedirEntrada(ip: string, codigo: string): boolean;
  http(ip: string): boolean;
  /** Um balde novo, para o socket guardar. */
  porSocket(): BaldeFichas;
  /** Devolve uma ficha tirada da chave (sem passar da capacidade); chave sem balde é ignorada. */
  devolver(chave: ChaveLimite): void;
  /** Quanto falta para a chave ter ficha; 0 se já tem. Não gasta nada. */
  esperaMs(chave: ChaveLimite): number;
};

export function criarLimites(
  agora: () => number,
  valores: ValoresLimites = LIMITES_PADRAO,
): Limites {
  // a ordem de inserção do Map é a do último uso: as expiradas ficam sempre no começo
  const chaves = new Map<ChaveLimite, { balde: BaldeFichas; usadaEm: number }>();

  const expirar = (instante: number): void => {
    for (const [chave, { usadaEm }] of chaves) {
      if (instante - usadaEm < EXPIRA_MS) break;
      chaves.delete(chave);
    }
  };

  const tirar = (chave: ChaveLimite, { capacidade, porMinuto }: ValorLimite): boolean => {
    const instante = agora();
    expirar(instante);
    const balde = chaves.get(chave)?.balde ?? new BaldeFichas(capacidade, porMinuto, agora);
    chaves.delete(chave);
    chaves.set(chave, { balde, usadaEm: instante });
    return balde.tirar();
  };

  return {
    naoExiste: (ip) => tirar(`naoExiste:${ip}`, valores.naoExiste),
    pedirEntrada: (ip, codigo) => tirar(`pedirEntrada:${ip}:${codigo}`, valores.pedirEntrada),
    http: (ip) => tirar(`http:${ip}`, valores.http),
    porSocket: () =>
      new BaldeFichas(valores.porSocket.capacidade, valores.porSocket.porMinuto, agora),
    devolver(chave) {
      expirar(agora());
      chaves.get(chave)?.balde.devolver();
    },
    esperaMs(chave) {
      expirar(agora());
      return chaves.get(chave)?.balde.esperaMs() ?? 0;
    },
  };
}

/** Os 8 grupos de um IPv6 já validado pelo `isIP`. */
function gruposIpv6(ip: string): number[] {
  // o final pode vir como IPv4 (`::ffff:1.2.3.4`): vira dois grupos
  const hex = ip.replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) =>
    [Number(a) * 256 + Number(b), Number(c) * 256 + Number(d)].map((n) => n.toString(16)).join(":"),
  );
  const [antes = "", depois] = hex.split("::");
  const ler = (parte: string): number[] =>
    parte === "" ? [] : parte.split(":").map((grupo) => Number.parseInt(grupo, 16));
  const inicio = ler(antes);
  if (depois === undefined) return inicio;
  const fim = ler(depois);
  return [...inicio, ...Array<number>(8 - inicio.length - fim.length).fill(0), ...fim];
}

/**
 * Endereço na forma que vira chave de limite, ou `null` se não for IP. Aceita porta (`a.b.c.d:p`,
 * `[v6]:p`). IPv4 mapeado em IPv6 vira o IPv4; o resto do IPv6 vale pelo /64, que é o que cada
 * assinante recebe e dentro do qual troca de endereço à vontade.
 */
function normalizarIp(valor: string): string | null {
  const texto = valor.trim();
  const semPorta = /^([^:]+):\d+$/.exec(texto)?.[1];
  if (semPorta !== undefined) return isIP(semPorta) === 4 ? semPorta : null;
  const entreColchetes = /^\[(.*)\](?::\d+)?$/.exec(texto)?.[1];
  if (entreColchetes !== undefined && isIP(entreColchetes) !== 6) return null;
  const ip = entreColchetes ?? texto;
  const versao = isIP(ip);
  if (versao !== 6) return versao === 4 ? ip : null;

  const grupos = gruposIpv6(ip.replace(/%.*$/, ""));
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0] = grupos;
  if ((a | b | c | d | e) === 0 && f === 0xffff) {
    return [g >> 8, g & 0xff, h >> 8, h & 0xff].join(".");
  }
  return `${[a, b, c, d].map((n) => n.toString(16)).join(":")}::/64`;
}

/**
 * IP do cliente, normalizado. Com `cabecalhoIp`, vale o valor de número `saltosProxy` contado do
 * fim da lista, o que o proxy confiável acrescentou: o começo da lista é escrito pelo cliente.
 * Sem um IP válido ali, vale o do socket.
 */
export function ipDe(
  cabecalhos: Headers | Record<string, string | string[] | undefined>,
  remoto: string | undefined,
  cabecalhoIp: string | null,
  saltosProxy: number,
): string {
  const doSocket = (): string => normalizarIp(remoto ?? "") ?? "desconhecido";
  if (!cabecalhoIp) return doSocket();
  const nome = cabecalhoIp.toLowerCase();
  const bruto = cabecalhos instanceof Headers ? cabecalhos.get(nome) : cabecalhos[nome];
  const lista = (Array.isArray(bruto) ? bruto.join(",") : (bruto ?? "")).split(",");
  return normalizarIp(lista[lista.length - saltosProxy] ?? "") ?? doSocket();
}
