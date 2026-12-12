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

export const CHAVE_LOCAL = "bdv-revisao-e1";
const COLECAO = "revisaoE1";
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

function lerLocal(): Map<string, Marca> {
  try {
    const guardado: unknown = JSON.parse(localStorage.getItem(CHAVE_LOCAL) ?? "{}");
    return lerMarcas(Object.entries(guardado ?? {}));
  } catch {
    return new Map();
  }
}

/** Devolve false quando o navegador bloqueia o armazenamento. */
function gravarLocal(marcas: Map<string, Marca>): boolean {
  try {
    localStorage.setItem(CHAVE_LOCAL, JSON.stringify(Object.fromEntries(marcas)));
    return true;
  } catch {
    return false;
  }
}

export function abrirRevisao(aoMudar: (r: Revisao) => void): {
  salvar(bloco: string, marca: Marca): Promise<void>;
  fechar(): void;
} {
  let marcas = lerLocal();
  /** Só recebe valor depois que a primeira leitura respondeu: antes disso nada é gravado nele. */
  let db: Db | null = null;
  let fechada = false;
  const mudadosNestaVisita = new Set<string>();
  const noDb = new Map<string, string>();
  const filas = new Map<string, Promise<void>>();

  function avisar(compartilhada: boolean) {
    if (!fechada) aoMudar({ marcas: Object.fromEntries(marcas), compartilhada });
  }

  /** Uma gravação por vez em cada documento, sempre com o valor mais novo e só se ele mudou. */
  function enviar(bloco: string, destino: Db): Promise<void> {
    const anterior = filas.get(bloco) ?? Promise.resolve();
    const atual = anterior
      .catch(() => {})
      .then(async () => {
        const marca = marcas.get(bloco);
        const texto = JSON.stringify(marca);
        if (!marca || noDb.get(bloco) === texto) return;
        await destino.doc(`${COLECAO}/${bloco}`).set(marca);
        noDb.set(bloco, texto);
      });
    filas.set(bloco, atual);
    return atual;
  }

  async function conectar() {
    // Pode levar mais de 60 s: não há limite aqui, quem avisa da demora é a tela.
    const aberto = await window.claude?.use("db");
    if (!aberto || fechada) return;
    const leitura = await aberto.collection(COLECAO).get();
    if (fechada) return;
    const doDb = lerMarcas(leitura.docs.filter((d) => d.exists).map((d) => [d.id, d.data()]));
    for (const [bloco, marca] of doDb) noDb.set(bloco, JSON.stringify(marca));

    const locais = marcas;
    marcas = new Map([...locais, ...doDb]);
    for (const bloco of mudadosNestaVisita) {
      const local = locais.get(bloco);
      if (local) marcas.set(bloco, local);
    }
    gravarLocal(marcas);
    db = aberto;
    avisar(true);

    // Leitura vinda do cache pode estar incompleta: aí só sobe o que mudou nesta visita.
    const subir = leitura.metadata.fromCache ? mudadosNestaVisita : marcas.keys();
    await Promise.all([...subir].map((bloco) => enviar(bloco, aberto)));
  }

  avisar(false);
  conectar().catch(() => avisar(false));

  return {
    async salvar(bloco, marca) {
      const notaMudou = marca.nota !== (marcas.get(bloco)?.nota ?? "");
      marcas.set(bloco, marca);
      mudadosNestaVisita.add(bloco);
      const guardou = gravarLocal(marcas);
      if (db && notaMudou) await new Promise((seguir) => setTimeout(seguir, PAUSA_NOTA_MS));
      if (db) return enviar(bloco, db);
      if (!guardou) throw new Error("O navegador não deixou salvar.");
    },
    fechar() {
      fechada = true;
    },
  };
}
