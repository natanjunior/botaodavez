/** Os textos das telas do organizador (spec E5). */

import type { ErroApi } from "./api.ts";
import { juntarNomes } from "./formato.ts";
import type { ResultadoEntrar } from "./sessao.ts";

/** Recusa ou erro que a pessoa não tem como entender nem resolver: tentar de novo. */
export const RECUSA_GENERICA = "Algo deu errado. Tenta de novo.";

const ERROS_API: Record<Exclude<ErroApi, "semSessao" | "confirmacao">, string> = {
  bancoIndisponivel: "O banco está em pausa. Reative o projeto no Supabase e tente de novo.",
  semCodigo: "Não deu para criar o jogo agora. Tenta de novo.",
  limite: "Muitos pedidos seguidos. Espera um pouco.",
  outro: RECUSA_GENERICA,
};

export function textoDoErroApi(erro: Exclude<ErroApi, "semSessao" | "confirmacao">): string {
  return ERROS_API[erro];
}

export const NOME_MUDOU = "O nome desse jogo mudou. Confira e tente de novo.";

// Login e cabeçalho da página
export const ENTRAR_COMO_ORGANIZADOR = "ENTRAR COMO ORGANIZADOR";
export const CAMPO_EMAIL = "E-MAIL";
export const CAMPO_SENHA = "SENHA";
export const ENTRAR = "ENTRAR";
export const AJUDA_CONTA = "Não tem conta? Peça para quem cuida do Botão da Vez.";
const ERROS_ENTRAR: Record<Exclude<ResultadoEntrar, "ok">, string> = {
  credenciais: "E-mail ou senha não conferem.",
  indisponivel: "Não deu para entrar agora. Tenta de novo em instantes.",
  limite: "Muitas tentativas. Espera um pouco e tenta de novo.",
};
export function textoDoErroEntrar(erro: Exclude<ResultadoEntrar, "ok">): string {
  return ERROS_ENTRAR[erro];
}
export const SAIR = "SAIR";
export const VOLTAR_AOS_JOGOS = "VOLTAR AOS JOGOS";
export const MEUS_JOGOS = "MEUS JOGOS";
export const MESA = "MESA";
export const JOGO_NAO_EXISTE = "Não achamos esse jogo.";

function maiusculas(texto: string): string {
  return texto.toLocaleUpperCase("pt-BR");
}

// Mesa: bloco RODADA
export const DESEMPATE = "DESEMPATE";
export const ESCALE_DOIS = "Escale pelo menos 2 jogadores";
export const SEM_CONEXAO = "Sem conexão com o servidor";
export const SEM_VENCEDOR = "Sem vencedor";
export const CONSEQUENCIA_EMPATE = "Jogar de novo deixa o empate sem vencedor.";
export const DIVIDIR_DOIS = "OS DOIS GANHAM";

/** "Ana está offline" · "Ana e Pedro estão offline". */
export function estaoOffline(nomes: readonly string[]): string {
  return `${juntarNomes(nomes)} ${nomes.length === 1 ? "está" : "estão"} offline`;
}

/** "Pedro saiu do jogo" · "Ana e Pedro saíram do jogo" (empatado que saiu ou foi tirado). */
export function saiuDoJogo(nomes: readonly string[]): string {
  return `${juntarNomes(nomes)} ${nomes.length === 1 ? "saiu" : "saíram"} do jogo`;
}

/** Empatado que saiu e cujo nome a mesa não tem mais (fora da ordem da última rodada). */
export const SAIU_ALGUEM = "Alguém do empate saiu do jogo";

/** "JOGAR SEM ANA" · "JOGAR SEM ELES" (D-71, sem artigo). */
export function jogarSem(nomes: readonly string[]): string {
  const [unico] = nomes;
  return nomes.length === 1 && unico !== undefined
    ? `JOGAR SEM ${maiusculas(unico)}`
    : "JOGAR SEM ELES";
}

/** "FECHAR SEM PEDRO" (D-71). */
export function fecharSem(nome: string): string {
  return `FECHAR SEM ${maiusculas(nome)}`;
}

/** "Aguardando Pedro (offline)" (CEN-38). */
export function aguardandoOffline(nome: string): string {
  return `Aguardando ${nome} (offline)`;
}

/** "ANA E PEDRO VENCERAM!" (empate dividido). */
export function venceram(nomes: readonly string[]): string {
  return `${maiusculas(juntarNomes(nomes))} VENCERAM!`;
}

/** "OS 3 GANHAM"; para dois, `DIVIDIR_DOIS`. */
export function dividirN(n: number): string {
  return `OS ${n} GANHAM`;
}

/** "Ana e Pedro continuam empatados." (D-79). */
export function continuamEmpatados(nomes: readonly string[]): string {
  return `${juntarNomes(nomes)} continuam empatados.`;
}
