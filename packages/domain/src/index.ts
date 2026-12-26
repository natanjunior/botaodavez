export const VERSAO_PRODUTO = "2.1.0";

export { ALFABETO_CODIGO, gerarCodigo, normalizarCodigo } from "./codigo.ts";
export { CONFIG_JOGO_PADRAO, type ConfigJogo, duracaoAmarelo } from "./config.ts";
export { participacaoAtual, rodadaEmAndamento, ultimaRodada } from "./consultas.ts";
export { confirmaApagar, criarJogo, reduzir } from "./jogo.ts";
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
export { type ItemPlacar, placar, posicoesDoPlacar } from "./placar.ts";
export type {
  EmpateVisivel,
  ItemOrdemVisivel,
  JogadorVisivel,
  PedidoVisivel,
  Publico,
  Retrato,
  RodadaVisivel,
  VencedorVisivel,
} from "./projecao.ts";
export { projetar } from "./projecao.ts";
export {
  BATIDA_MS,
  esquemaEnvelopeServidor,
  esquemaOla,
  FECHAMENTO,
  type MensagemServidor,
  NAO_RECONECTA,
  type Ola,
  PRAZO_OLA_MS,
  PRAZO_PING_IMEDIATO_MS,
  SILENCIO_CLIENTE_MS,
  TAMANHO_MAX_QUADRO,
  TIPOS_RETRATO,
  TOKEN_VALIDO,
} from "./protocolo.ts";
export { calcularResultado } from "./resultado.ts";
export { retomar } from "./retomar.ts";
export { bloqueioJogar, empatePendente, indisponiveis, proximoPrazo } from "./rodada.ts";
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
