/**
 * Os textos do telão (spec §6.9). Os de rodada, empate e fim são os mesmos do celular e vêm de
 * `jogador/textos.ts` (`rodadaN`, `E_O_VENCEDOR`, `EMPATE`, `EMPATE_APOIO`, `NINGUEM_VENCEU`,
 * `RODADA_PARADA`, `FIM_DE_JOGO`, `venceu`).
 */

export const LINK_INVALIDO = "Esse link de telão não vale mais. Peça o link novo na mesa.";

/** `endereco` é o do `enderecoVisivel`: sem `http` e sem a porta padrão (DT-13). */
export function entreEm(endereco: string): string {
  return `Entre em ${endereco}`;
}

/** O nome do QR para o leitor de tela. */
export function qrPara(endereco: string): string {
  return `QR code para entrar em ${endereco}`;
}

export const ULTIMO_VENCEDOR = "ÚLTIMO VENCEDOR";
export const ULTIMOS_VENCEDORES = "ÚLTIMOS VENCEDORES";
export const VALENDO = "VALENDO!";
export const LIGAR_SOM = "LIGAR SOM";

/* R1 (spec §7.6): textos novos, escolha do Claude, para o Natan conferir no teste da L3. */
export const TELAO_SEM_SOM = "O telão está sem som. Clique para ouvir o rufar e a vitória.";
export const TELA_CHEIA = "TELA CHEIA";
export const APONTE_A_CAMERA = "Aponte a câmera do celular para o QR.";
export const FIM_MAIS_VITORIAS = "FIM DE JOGO · MAIS VITÓRIAS";

export function rodadaValendo(n: number): string {
  return `RODADA ${n} · ${VALENDO}`;
}

export function naDisputa(n: number): string {
  return `${n} NA DISPUTA`;
}

export function jaApertaram(n: number, total: number): string {
  return `JÁ APERTARAM ${n}/${total}`;
}
