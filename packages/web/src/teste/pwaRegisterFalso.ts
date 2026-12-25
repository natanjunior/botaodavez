import type { RegisterSWOptions } from "vite-plugin-pwa/types";

/**
 * O falso do módulo virtual `virtual:pwa-register` nos testes (alias no `vite.config.ts`): guarda
 * as opções que o `registerSW` recebeu e conta as chamadas da função de atualizar.
 */
export const opcoesRecebidas: {
  opcoes: RegisterSWOptions | null;
  registros: number;
  /** O argumento (`recarregar`) de cada chamada da função de atualizar. */
  atualizacoes: boolean[];
} = { opcoes: null, registros: 0, atualizacoes: [] };

export function registerSW(
  opcoes: RegisterSWOptions = {},
): (recarregar?: boolean) => Promise<void> {
  opcoesRecebidas.opcoes = opcoes;
  opcoesRecebidas.registros += 1;
  return (recarregar) => {
    opcoesRecebidas.atualizacoes.push(recarregar ?? false);
    return Promise.resolve();
  };
}

export function __zerarPwaFalso(): void {
  opcoesRecebidas.opcoes = null;
  opcoesRecebidas.registros = 0;
  opcoesRecebidas.atualizacoes = [];
}
