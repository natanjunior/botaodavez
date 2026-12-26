/**
 * O `localStorage` pode faltar: o acesso à propriedade lança com o armazenamento bloqueado, e o
 * `setItem` lança com a cota cheia. Aqui nada lança: o que o navegador não guarda fica numa
 * reserva na memória da página, e recarregar esquece.
 */
function criarArmazenamento(): Storage {
  let local: Storage | null = null;
  try {
    local = window.localStorage;
  } catch {
    // sem acesso: só a reserva
  }
  /** O que só a página sabe. `null` = apagado aqui, mas o `localStorage` não deixou apagar. */
  const reserva = new Map<string, string | null>();

  function chaves(): string[] {
    const todas = new Set<string>();
    try {
      for (let i = 0; local !== null && i < local.length; i++) {
        const chave = local.key(i);
        if (chave !== null) todas.add(chave);
      }
    } catch {
      // sem listar o `localStorage`: ficam as da reserva
    }
    for (const [chave, valor] of reserva) {
      if (valor === null) todas.delete(chave);
      else todas.add(chave);
    }
    return [...todas];
  }

  function removeItem(chave: string): void {
    try {
      local?.removeItem(chave);
      reserva.delete(chave);
    } catch {
      reserva.set(chave, null);
    }
  }

  return {
    getItem(chave) {
      const daReserva = reserva.get(chave);
      if (daReserva !== undefined) return daReserva;
      try {
        return local?.getItem(chave) ?? null;
      } catch {
        return null;
      }
    },
    setItem(chave, valor) {
      try {
        if (local !== null) {
          local.setItem(chave, valor);
          reserva.delete(chave);
          return;
        }
      } catch {
        // cota cheia ou bloqueado: fica na reserva
      }
      reserva.set(chave, String(valor));
    },
    removeItem,
    key: (i) => chaves()[i] ?? null,
    get length() {
      return chaves().length;
    },
    clear() {
      for (const chave of chaves()) removeItem(chave);
    },
  };
}

let daPagina: Storage | null = null;

/** O armazenamento do aparelho que nunca lança: um só por página. */
export function armazenamentoSeguro(): Storage {
  daPagina ??= criarArmazenamento();
  return daPagina;
}

/** Só para os testes: `null` volta a criar o real na próxima chamada. */
export function __trocarArmazenamento(s: Storage | null): void {
  daPagina = s;
}
