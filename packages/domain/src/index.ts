export const VERSAO_PRODUTO = "2.1.0";

export { ALFABETO_CODIGO, gerarCodigo, normalizarCodigo } from "./codigo.ts";
export { CONFIG_JOGO_PADRAO, type ConfigJogo, duracaoAmarelo } from "./config.ts";
export {
  confirmaApagar,
  criarJogo,
  participacaoAtual,
  reduzir,
  rodadaEmAndamento,
  ultimaRodada,
} from "./jogo.ts";
export { esquemaMensagemCliente, type MensagemCliente } from "./mensagens.ts";
export {
  chaveNome,
  contarGrafemas,
  LIMITE_BRUTO_NOME,
  LIMITE_NOME_JOGADOR,
  LIMITE_NOME_JOGO,
  nomePadraoJogo,
  normalizarNome,
} from "./nome.ts";
export { type ItemPlacar, placar } from "./placar.ts";
export type {
  ItemOrdemVisivel,
  JogadorVisivel,
  PedidoVisivel,
  Publico,
  Retrato,
  RodadaVisivel,
  VencedorVisivel,
} from "./projecao.ts";
export { projetar } from "./projecao.ts";
export { calcularResultado } from "./resultado.ts";
export { bloqueioJogar, indisponiveis, proximoPrazo } from "./rodada.ts";
export type {
  Ator,
  Comando,
  DadosAvatar,
  EstadoJogo,
  EstadoParticipacao,
  EstadoPresenca,
  Evento,
  ItemOrdem,
  Participacao,
  Recusa,
  Resposta,
  ResultadoRodada,
  Rodada,
  Saida,
  TipoComando,
} from "./tipos.ts";
