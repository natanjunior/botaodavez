/** "ok" = aprovo, "adj" = ajustar. */
export type Marca = { v: "ok" | "adj" | ""; nota: string; escolha: string[] };
export type Revisao = { marcas: Record<string, Marca>; compartilhada: boolean };

type Documento = { id: string; exists: boolean; data(): unknown };
type Db = {
  doc(caminho: string): { set(dados: Marca): Promise<unknown> };
  collection(nome: string): {
    get(): Promise<{ docs: Documento[]; metadata: { fromCache: boolean } }>;
  };
};

declare global {
  interface Window {
    /** Só existe quando a página está publicada como artefato. */
    claude?: { use(nome: "db"): Promise<Db | null> };
  }
}

export const CHAVE_LOCAL = "bdv-revisao-e1v2";
/** Blocos mudados que o db ainda não confirmou; sobrevivem a fechar a página. */
export const CHAVE_PENDENTES = "bdv-revisao-e1v2-pendentes";
const COLECAO = "revisaoE1v2";
const PAUSA_NOTA_MS = 400;

/** O que vem do navegador ou do db não é confiável: fora do formato, é como se não existisse. */
function lerMarca(dado: unknown): Marca | null {
  if (typeof dado !== "object" || dado === null) return null;
  const { v, nota, escolha } = dado as Record<string, unknown>;
  if (v !== "ok" && v !== "adj" && v !== "") return null;
  if (typeof nota !== "string" || !Array.isArray(escolha)) return null;
  return { v, nota, escolha: escolha.filter((item) => typeof item === "string") };
}

function lerMarcas(pares: [string, unknown][]): Map<string, Marca> {
  const marcas = new Map<string, Marca>();
  for (const [bloco, dado] of pares) {
    const marca = lerMarca(dado);
    if (marca) marcas.set(bloco, marca);
  }
  return marcas;
}

function lerLocal(): { marcas: Map<string, Marca>; pendentes: Set<string> } {
  try {
    const guardado: unknown = JSON.parse(localStorage.getItem(CHAVE_LOCAL) ?? "{}");
    const marcas = lerMarcas(Object.entries(guardado ?? {}));
    const lista: unknown = JSON.parse(localStorage.getItem(CHAVE_PENDENTES) ?? "[]");
    const blocos = Array.isArray(lista) ? lista.filter((bloco) => marcas.has(bloco)) : [];
    return { marcas, pendentes: new Set(blocos) };
  } catch {
    return { marcas: new Map(), pendentes: new Set() };
  }
}

type Pausa = {
  timer?: ReturnType<typeof setTimeout>;
  liberar: () => void;
  gravacao: Promise<void>;
};

/**
 * `aoFalhar` avisa que marcas feitas antes de o db responder não subiram. Depois disso, quem
 * chama `salvar` fica sabendo pela própria promessa, que só se cumpre quando nada falhou.
 */
export function abrirRevisao(
  aoMudar: (r: Revisao) => void,
  aoFalhar?: () => void,
): {
  salvar(bloco: string, marca: Marca): Promise<void>;
  fechar(): void;
} {
  const local = lerLocal();
  let marcas = local.marcas;
  const pendentes = local.pendentes;
  /** Só recebe valor depois que a primeira leitura respondeu: antes disso nada é gravado nele. */
  let db: Db | null = null;
  let fechada = false;
  const noDb = new Map<string, string>();
  const filas = new Map<string, Promise<void>>();
  const falhas = new Map<string, unknown>();
  const pausas = new Map<string, Pausa>();

  function avisar(compartilhada: boolean) {
    if (!fechada) aoMudar({ marcas: Object.fromEntries(marcas), compartilhada });
  }

  /** Devolve false quando o navegador bloqueia o armazenamento. */
  function gravarLocal(): boolean {
    try {
      localStorage.setItem(CHAVE_LOCAL, JSON.stringify(Object.fromEntries(marcas)));
      localStorage.setItem(CHAVE_PENDENTES, JSON.stringify([...pendentes]));
      return true;
    } catch {
      return false;
    }
  }

  async function gravar(bloco: string, destino: Db) {
    const marca = marcas.get(bloco);
    // Fechada, outra abertura pode ser a dona do navegador: o bloco segue pendente para ela.
    if (!marca || fechada) return;
    const texto = JSON.stringify(marca);
    try {
      if (noDb.get(bloco) !== texto) await destino.doc(`${COLECAO}/${bloco}`).set(marca);
    } catch (erro) {
      falhas.set(bloco, erro);
      return;
    }
    noDb.set(bloco, texto);
    falhas.delete(bloco);
    // Se mudou durante a gravação, o valor novo continua pendente.
    if (!fechada && JSON.stringify(marcas.get(bloco)) === texto) {
      pendentes.delete(bloco);
      gravarLocal();
    }
  }

  /** Uma gravação por vez em cada documento, sempre com o valor mais novo e só se ele mudou. */
  function enviar(bloco: string, destino: Db): Promise<void> {
    const atual = (filas.get(bloco) ?? Promise.resolve()).then(() => gravar(bloco, destino));
    filas.set(bloco, atual);
    return atual;
  }

  /** Sobe tudo o que está pendente, menos a nota que ainda está sendo digitada. */
  async function enviarPendentes(destino: Db): Promise<void> {
    const blocos = [...pendentes].filter((bloco) => !pausas.has(bloco));
    await Promise.all(blocos.map((bloco) => enviar(bloco, destino)));
    for (const erro of falhas.values()) throw erro;
  }

  /** Cada letra reinicia a contagem; todas esperam a mesma gravação. */
  function gravarDepoisDaPausa(bloco: string, destino: Db): Promise<void> {
    let pausa = pausas.get(bloco);
    if (pausa) {
      clearTimeout(pausa.timer);
    } else {
      const { promise, resolve } = Promise.withResolvers<void>();
      pausa = {
        liberar: () => {
          pausas.delete(bloco);
          resolve();
        },
        gravacao: promise.then(() => enviarPendentes(destino)),
      };
      pausas.set(bloco, pausa);
    }
    pausa.timer = setTimeout(pausa.liberar, PAUSA_NOTA_MS);
    return pausa.gravacao;
  }

  async function conectar() {
    // Pode levar mais de 60 s: não há limite aqui, quem avisa da demora é a tela.
    const aberto = await window.claude?.use("db");
    if (!aberto || fechada) return;
    const leitura = await aberto.collection(COLECAO).get();
    if (fechada) return;
    const doDb = lerMarcas(leitura.docs.filter((d) => d.exists).map((d) => [d.id, d.data()]));
    for (const [bloco, marca] of doDb) noDb.set(bloco, JSON.stringify(marca));

    // Vale o db, menos no que ele ainda não recebeu. Documento que sumiu de lá some daqui
    // também, a não ser que a leitura tenha vindo do cache, que pode estar incompleto.
    const locais = marcas;
    marcas = new Map(leitura.metadata.fromCache ? [...locais, ...doDb] : doDb);
    for (const bloco of pendentes) {
      const marca = locais.get(bloco);
      if (marca) marcas.set(bloco, marca);
    }
    gravarLocal();
    db = aberto;
    avisar(true);
    // Falhar aqui não desfaz a conexão: o que faltou sobe no próximo salvamento.
    enviarPendentes(aberto).catch(() => {
      if (!fechada) aoFalhar?.();
    });
  }

  avisar(false);
  conectar().catch(() => avisar(false));

  return {
    async salvar(bloco, marca) {
      const antes = marcas.get(bloco);
      const soNota =
        marca.nota !== (antes?.nota ?? "") &&
        marca.v === (antes?.v ?? "") &&
        JSON.stringify(marca.escolha) === JSON.stringify(antes?.escolha ?? []);
      marcas.set(bloco, marca);
      pendentes.add(bloco);
      const guardou = gravarLocal();
      if (!db) {
        if (!guardou) throw new Error("O navegador não deixou salvar.");
        return;
      }
      if (soNota) return gravarDepoisDaPausa(bloco, db);
      const pausa = pausas.get(bloco);
      if (!pausa) return enviarPendentes(db);
      clearTimeout(pausa.timer);
      pausa.liberar();
      return pausa.gravacao;
    },
    fechar() {
      fechada = true;
      // A nota em pausa já está no navegador como pendente: sobe na próxima abertura.
      for (const pausa of pausas.values()) clearTimeout(pausa.timer);
    },
  };
}
