/**
 * Um `BroadcastChannel` falso em memória para os testes das abas: entrega cada mensagem, na hora,
 * às outras instâncias abertas com o mesmo nome (nunca à que mandou), como o navegador faz entre
 * abas da mesma origem.
 */
export class CanalFalso extends EventTarget {
  static abertos: CanalFalso[] = [];

  readonly name: string;
  private fechado = false;

  constructor(nome: string) {
    super();
    this.name = nome;
    CanalFalso.abertos.push(this);
  }

  postMessage(dados: unknown): void {
    if (this.fechado) throw new Error("canal fechado");
    // cópia da lista: quem responde a uma mensagem pode abrir ou fechar canais no meio
    for (const outro of [...CanalFalso.abertos]) {
      if (outro === this || outro.name !== this.name || outro.fechado) continue;
      outro.dispatchEvent(new MessageEvent("message", { data: structuredClone(dados) }));
    }
  }

  close(): void {
    this.fechado = true;
    CanalFalso.abertos = CanalFalso.abertos.filter((c) => c !== this);
  }

  static zerar(): void {
    for (const c of [...CanalFalso.abertos]) c.close();
  }
}
