/** Os textos das telas do organizador (spec E5). */

import { LIMITE_NOME_JOGO } from "@bdv/domain";
import type { ErroApi, JogoDaLista } from "./api.ts";
import { juntarNomes, rodadasDoJogo } from "./formato.ts";
import type { ResultadoEntrar } from "./sessao.ts";

/** Recusa ou erro que a pessoa não tem como entender nem resolver: tentar de novo. */
export const RECUSA_GENERICA = "Algo deu errado. Tenta de novo.";

const ERROS_API: Record<Exclude<ErroApi, "semSessao" | "confirmacao">, string> = {
  bancoIndisponivel: "O banco está em pausa. Reative o projeto no Supabase e tente de novo.",
  semCodigo: "Não deu para criar o jogo agora. Tenta de novo.",
  limite: "Muitos pedidos seguidos. Espera um pouco.",
  outro: RECUSA_GENERICA,
  // Só MEUS JOGOS trata a rede à parte (a T11); nas outras telas é o mesmo aviso.
  rede: RECUSA_GENERICA,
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
export const EMAIL_INVALIDO = "Confere o e-mail: falta o @ ou o final.";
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
export const MEUS_JOGOS = "MEUS JOGOS";
export const MESA = "MESA";
export const JOGO_NAO_EXISTE = "Não achamos esse jogo.";

// Mesa: conexão e fim
export const JOGO_APAGADO = "Esse jogo foi apagado.";
export const GRAVACAO_ATRASADA = "O jogo continua, mas a gravação está atrasada.";
export const GRAVACAO_FALHOU =
  "O jogo continua, mas as últimas rodadas podem não ficar gravadas. Avise quem cuida do Botão da Vez.";

/** "3 vitórias · melhor 0,287"; sem o "· melhor" para quem nunca teve tempo. */
export function detalheDoPlacar(vitorias: string, melhor: string | null): string {
  return melhor === null ? vitorias : `${vitorias} · melhor ${melhor}`;
}

function maiusculas(texto: string): string {
  return texto.toLocaleUpperCase("pt-BR");
}

// Mesa: bloco RODADA
export const DESEMPATE = "DESEMPATE";
export const ESCALE_DOIS = "Escale pelo menos 2 jogadores";
export { FECHAR, SEM_CONEXAO_SERVIDOR as SEM_CONEXAO } from "../jogador/textos.ts";
export const SEM_VENCEDOR = "Sem vencedor";
export const CONSEQUENCIA_EMPATE = "Jogar de novo deixa o empate sem vencedor.";
export const DIVIDIR_DOIS = "OS DOIS GANHAM";
export const ESCALADOS = "ESCALADOS";
export const ESCALE_QUEM = "Escale quem vai disputar";
export const JOGAR = "JOGAR";
export const JOGAR_OUTRA_VEZ = "JOGAR OUTRA VEZ";
export const PARAR = "PARAR";
export const DESEMPATAR = "DESEMPATAR";
export const TROCAR_JOGADORES = "TROCAR JOGADORES";
/** O atalho impresso ao lado da tecla (D-75). */
export const ATALHO_ESPACO = "ESPAÇO";
export const ATALHO_ESC = "ESC";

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

// Mesa: blocos PEDIDOS PARA ENTRAR e JOGADORES
export const PEDIDOS_PARA_ENTRAR = "PEDIDOS PARA ENTRAR";
export const ACEITAR = "ACEITAR";
export const RECUSAR = "RECUSAR";
export const COLUNAS_PEDIDOS = ["Pedido", "Resposta"] as const;
export const JOGADORES = "JOGADORES";
export const COLUNAS_JOGADORES = ["Jogador", "Escalação", "Jogo"] as const;
export const ESCALAR = {
  acoes: ["ESCALAR", "REMOVER"],
  estados: ["NÃO ESCALADO", "ESCALADO"],
} as const;
export const SEM_JOGADORES = "Ninguém entrou ainda. Mostre o QR para a família.";
export const TIRAR = "TIRAR";

/** "PEDIDOS PARA ENTRAR · 2". */
export function pedidosParaEntrar(n: number): string {
  return `${PEDIDOS_PARA_ENTRAR} · ${n}`;
}

/** O nome da tecla para o leitor de tela: "ACEITAR Ana". */
export function comNome(tecla: string, nome: string): string {
  return `${tecla} ${nome}`;
}

/** "Ana pediu para entrar" · "Ana e Pedro pediram para entrar" (região viva). */
export function pediuParaEntrar(nomes: readonly string[]): string {
  return `${juntarNomes(nomes)} ${nomes.length === 1 ? "pediu" : "pediram"} para entrar`;
}

/** O nome da lixeira da linha. */
export function tirarDoJogo(nome: string): string {
  return `Tirar ${nome} do jogo`;
}

export function perguntaTirar(nome: string): string {
  return `Tirar ${nome} do jogo?`;
}

export function consequenciaDeTirar(nome: string): string {
  return `${nome} sai da sala, mas pode pedir para entrar de novo.`;
}

// Meus jogos
export const NOVO_JOGO = "NOVO JOGO";
export const ABRIR = "ABRIR";
export const APAGAR = "APAGAR";
export const SEM_JOGOS = "Nenhum jogo ainda. Toque em NOVO JOGO para começar.";
export const CAMPO_NOME_OU_CODIGO = "Nome ou código do jogo";

/** "K7M4Q · 12 rodadas · encerrado": o código em letra comum dentro da linha (D-69). */
export function detalheDoJogo({ codigo, rodadas, encerrado }: JogoDaLista): string {
  return `${codigo} · ${rodadasDoJogo(rodadas)}${encerrado ? " · encerrado" : ""}`;
}

/** O nome da lixeira da linha. */
export function apagarJogo(nome: string): string {
  return `Apagar ${nome}`;
}

export function perguntaApagar(nome: string): string {
  return `Apagar o ${nome}?`;
}

/** A consequência pelo número de rodadas (D-76). */
export function consequenciaDeApagar(rodadas: number): string {
  if (rodadas === 0) return "Esse jogo ainda não tem rodadas. Ele sai da sua lista.";
  return rodadas === 1
    ? "O jogo e a única rodada saem da sua lista. Não dá para desfazer."
    : `O jogo e as ${rodadas} rodadas saem da sua lista. Não dá para desfazer.`;
}

// Mesa: bloco JOGO
export const JOGO = "JOGO";
export const QR_DO_JOGO = "QR para entrar no jogo";
export const LINK_PARA_ENTRAR = "LINK PARA ENTRAR";
export const COPIAR_LINK = "COPIAR LINK";
export const LINK_COPIADO = "Link copiado";
export const NOME_DO_JOGO = "NOME DO JOGO";
export const RENOMEAR = "RENOMEAR";
export const SALVAR = "SALVAR";
export const CANCELAR = "CANCELAR";
export const NOME_DO_JOGO_INVALIDO = `Esse nome não vale. Tenta outro (até ${LIMITE_NOME_JOGO} letras).`;
export const TELAO = "TELÃO";
export const LINK_DO_TELAO = "LINK DO TELÃO";
export const ABRIR_TELAO = "ABRIR TELÃO";
export const COPIAR_LINK_TELAO = "COPIAR LINK DO TELÃO";
export const TROCAR_LINK_TELAO = "TROCAR LINK DO TELÃO";
export const PERGUNTA_TROCAR_LINK = "Trocar o link do telão?";
export const CONSEQUENCIA_TROCAR_LINK =
  "O telão aberto agora sai do ar e só volta com o link novo.";
export const TROCAR = "TROCAR";
export const ENCERRAR_JOGO = "ENCERRAR JOGO";
export const ENCERRAR = "ENCERRAR";

export function perguntaEncerrar(nome: string): string {
  return `Encerrar o ${nome}?`;
}

export function consequenciaDeEncerrar(rodadaEmAndamento: boolean): string {
  const base =
    "Os celulares e o telão mostram o FIM DE JOGO, e ninguém mais entra. Isso não dá para desfazer.";
  return rodadaEmAndamento ? `${base} A rodada em andamento para sem vencedor.` : base;
}

// R1 · L2: sidebar, coluna JOGO, RODADA e JOGADORES
export const ESCOLHA_UM_JOGO = "Escolha um jogo ou crie um novo.";

/** "aberto · 5 rodadas" · "aberto · 1 rodada" · "encerrado". */
export function estadoDoJogo(j: { encerrado: boolean; rodadas: number }): string {
  if (j.encerrado) return "encerrado";
  return `aberto · ${j.rodadas === 1 ? "1 rodada" : `${j.rodadas} rodadas`}`;
}

/** O nome do ⋯ de cada jogo da sidebar. */
export function maisOpcoesDe(nome: string): string {
  return `Mais opções de ${nome}`;
}

export const SAIR_DA_CONTA = {
  titulo: "Sair da conta neste aparelho?",
  consequencia: "Os jogos continuam. Para voltar, entre com e-mail e senha.",
  confirmar: "SAIR",
} as const;

export const COPIAR_CODIGO = "COPIAR CÓDIGO";
export const BAIXAR_QR_CODE = "BAIXAR QR CODE";
export const TENTAR_DE_NOVO = "TENTAR DE NOVO";

export const TECLA_ESCALAR = "ESCALAR";
export const ESCALADO_TECLA = "✓ ESCALADO";

/** O nome acessível fixo da tecla de alternância: "ESCALAR Ana" (M15). */
export function escalarNome(nome: string): string {
  return `${TECLA_ESCALAR} ${nome}`;
}

export const TIRAR_DO_JOGO = "TIRAR DO JOGO";
export const PROXIMA_RODADA_ROTULO = "PRÓXIMA RODADA";

/** O apoio da RODADA quando sobram menos de 2 online na escalação (O-01). */
export function escalacaoOffline(nomes: readonly string[]): string {
  if (nomes.length === 1) {
    return `${juntarNomes(nomes)} está offline. Espere a volta ou troque os jogadores.`;
  }
  return `${juntarNomes(nomes)} estão offline. Espere eles voltarem ou troque os jogadores.`;
}

export const DICA_ATALHO_ESPACO = "Atalho: barra de espaço";
export const DICA_ATALHO_ESC = "Atalho: Esc";

export const VITORIAS_MELHOR_TEMPO = "VITÓRIAS · MELHOR TEMPO";

export const CODIGO_COPIADO = "Código copiado";
export const CODIGO_DO_JOGO = "CÓDIGO DO JOGO";
