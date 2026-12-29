/** Todos os textos do jogador (D-68). Teclas em maiúsculas (D-40); avisos ao pé da letra. */

export const NOME_PRODUTO = "Botão da Vez";

export const CODIGO_INEXISTENTE = "Não achamos esse jogo. Confere o código?";
export const CAMPO_CODIGO = "Código do jogo";
export const CAMPO_NOME = "NOME";
/** Offline nas telas sem jogo (spec E6 §6.6): o aviso e o motivo da ENTRAR travada. */
export const SEM_INTERNET = "Sem internet";

export function nomeEmUso(nome: string): string {
  return `Já tem alguém com o nome ${nome} nesse jogo. Escolhe outro nome.`;
}
export const NOME_INVALIDO = "Esse nome não vale. Tenta outro.";
export const NOME_LONGO = "Até 20 letras";
export const NOME_VAZIO = "Escreve seu nome";

export const CARREGANDO = "Carregando…";
export const SALA = "SALA";
export const PROXIMA_RODADA = "PRÓXIMA RODADA";
export function rodadaN(numero: number): string {
  return `RODADA ${numero}`;
}
export const JOGADORES = "JOGADORES";
export const RIVAIS = "RIVAIS";
export const ULTIMO_VENCEDOR = "ÚLTIMO VENCEDOR";
export const MEU_TEMPO = "MEU TEMPO";
export const CODIGO_PEQUENO = "Código";

export const SEM_VENCEDOR_AINDA = "Ninguém venceu ainda";
export const SEM_JOGADORES = "Ninguém entrou ainda";
export const SEM_RIVAIS = "Só você nesta rodada";
export const SEM_ORDEM = "Ninguém apertou";
export const SEM_PLACAR = "Ninguém jogou";

export const LIMITE_ENTRADA = "Muita gente entrando agora. Tenta de novo em instantes.";
export const TROCAR_DEPOIS = "Dá para trocar depois desta rodada";
export const SAIR_DEPOIS = "Dá para sair depois desta rodada";
export const AGUARDANDO = "Aguardando o organizador aceitar…";
export const RECUSADO = "O organizador não aceitou sua entrada";
export const REMOVIDO = "Você saiu do jogo";
export const ERRO_PROGRAMA = "Algo deu errado. Recarrega a página.";
export const RECONECTANDO = "Reconectando…";

/** Versão nova do app (spec E6 §6.5, D-85): o aviso, a tecla e o rack de quem não pode seguir. */
export const VERSAO_NOVA = "Tem versão nova do Botão da Vez.";
export const ATUALIZE_O_APP_TEXTO = "Atualize o app para continuar jogando.";
export const ATUALIZAR = "ATUALIZAR";
export const ATUALIZE_O_APP = "ATUALIZE O APP";

/** O motivo das teclas que mandam um comando sem conexão: SAIR DO JOGO no celular e a mesa. */
export const SEM_CONEXAO_SERVIDOR = "Sem conexão com o servidor";

/**
 * A tela "sem conexão" (T11, spec E6 §6.6, D-87) das telas com jogo. O título é
 * `TITULO_SEM_CONEXAO`: o nome `SEM_CONEXAO` é o de `SEM_CONEXAO_SERVIDOR` na mesa.
 */
export const TITULO_SEM_CONEXAO = "SEM CONEXÃO";
export const SEM_CONEXAO_CELULAR =
  "Confere o Wi-Fi ou os dados do celular. O jogo volta sozinho quando a internet voltar.";
export const SEM_CONEXAO_COMPUTADOR =
  "Confere a internet deste computador. O jogo volta sozinho quando a internet voltar.";
export const LIMITE_REDE = "Muitas tentativas a partir desta rede. Tentando de novo em instantes.";
export const TENTANDO_EM_INSTANTES = "Tentando de novo em instantes";
export const TENTAR_AGORA = "TENTAR AGORA";

/** INSTALAR O APP (spec E6 §6.5, D-86): a tecla e os passos do iPhone. */
export const INSTALAR_O_APP = "INSTALAR O APP";
export const INSTALAR_NO_IPHONE = "INSTALAR NO IPHONE";
export const PASSO_COMPARTILHAR = "Toque em Compartilhar";
export const PASSO_ADICIONAR = "Depois em Adicionar à Tela de Início";
export const FECHAR = "FECHAR";

export const FORA_DESTA = "Você ficou fora desta rodada";
export const FORA_DESTA_APOIO = "Espera a próxima";
export const EMPATE_APOIO = "O organizador vai decidir";
export const ESCALADO_PROXIMA = "Você foi escalado para a próxima";

export const ENTRAR_NO_JOGO = "ENTRAR NO JOGO";
export const ENTRAR = "ENTRAR";
export const ENTRAR_COMO_OUTRA = "NÃO É VOCÊ? ENTRAR COMO OUTRA PESSOA";
export const TROCAR = "TROCAR";
export const TROCAR_NOME = "TROCAR NOME";
export const SALVAR = "SALVAR";
export const CANCELAR = "CANCELAR";
export const SAIR_DO_JOGO = "SAIR DO JOGO";
export const SAIR = "SAIR";
export const RECARREGAR = "RECARREGAR";
export const VOLTAR_AO_INICIO = "VOLTAR AO INÍCIO";
export const VOCE_FOI_ESCALADO = "VOCÊ FOI ESCALADO!";
export const E_O_VENCEDOR = "E O VENCEDOR É…";
export const EMPATE = "EMPATE!";
export const OS_DOIS_GANHAM = "OS DOIS GANHAM!";
export const TODOS_GANHAM = "TODOS GANHAM!";
export const NINGUEM_VENCEU = "NINGUÉM VENCEU";
export const RODADA_PARADA = "RODADA PARADA";
export const FIM_DE_JOGO = "FIM DE JOGO!";

export function venceu(nome: string): string {
  return `${nome.toLocaleUpperCase("pt-BR")} VENCEU!`;
}

export const ORDEM_DE_CHEGADA = "ORDEM DE CHEGADA";
export const PLACAR = "PLACAR";
export const MELHOR_DA_NOITE = "MELHOR TEMPO DA NOITE";
export const QUEIMOU = "QUEIMOU";
export const NAO_APERTOU = "NÃO APERTOU";

/** `2` → `"2º"`. */
export function posicaoN(posicao: number): string {
  return `${posicao}º`;
}
/** O botão de quem perdeu, com a posição: `"PERDEU · 2º"`. */
export function perdeuNa(posicao: number): string {
  return `PERDEU · ${posicaoN(posicao)}`;
}
/** O apoio do empate pendente: os nomes e quem decide. */
export function apoioEmpate(nomes: string): string {
  return `${nomes} · ${EMPATE_APOIO}`;
}
export function vitorias(n: number): string {
  return n === 1 ? "1 vitória" : `${n} vitórias`;
}

/** A barra do topo e o painel do jogador (spec R1 §7). */
export function menuDe(nome: string): string {
  return `Menu de ${nome}`;
}
export function jogoCodigo(codigo: string): string {
  return `Jogo ${codigo}`;
}
export const SOM = "Som";
export const FECHAR_MENU = "Fechar menu";
export const VOLTAR = "VOLTAR";
export const DICA_SILENCIOSO_IPHONE = "No iPhone, tire do modo silencioso para ouvir.";
export const ONLINE = "ONLINE";
export const LUZ_RECONECTANDO = "RECONECTANDO";

/** O card da rodada: quem vai disputar, o meu confronto e o resultado compacto (spec R1 §7.4). */
export const E_O_RESULTADO = "E O RESULTADO É…";

/** `["Ana", "Pedro", "Bia"]` → `"Ana, Pedro e Bia"`. */
function emLista(nomes: readonly string[]): string {
  if (nomes.length <= 1) return nomes.join("");
  return `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
}
/** Até 4 nomes, `"Ana × Pedro vão disputar"`; com 5 ou mais, `"Ana, Pedro e mais 4 vão disputar"`. */
export function vaoDisputar(nomes: readonly string[]): string {
  if (nomes.length <= 4) return `${nomes.join(" × ")} vão disputar`;
  return `${nomes.slice(0, 2).join(", ")} e mais ${nomes.length - 2} vão disputar`;
}
/** Até 4 nomes no total, `"Você × Fer × Ana"`; acima, `"Você e mais 5"`. */
export function confrontoComigo(outros: readonly string[]): string {
  if (outros.length <= 3) return ["Você", ...outros].join(" × ");
  return `Você e mais ${outros.length}`;
}
/** `"FER VENCEU! 0,254"`. */
export function venceuCompacto(nome: string, valor: string): string {
  return `${venceu(nome)} ${valor}`;
}
/** `"ANA E PEDRO VENCERAM! 0,300"`. */
export function venceramCompacto(nomes: readonly string[], valor: string): string {
  return `${emLista(nomes).toLocaleUpperCase("pt-BR")} VENCERAM! ${valor}`;
}

/** Fora do app: o navegador embutido (WhatsApp, Instagram) e a entrada pelo código. */
export const NAVEGADOR_EMBUTIDO =
  "Abra este link no navegador do celular (Chrome ou Safari) para não perder a sua vez.";
export const CODIGO_DO_JOGO = "CÓDIGO DO JOGO";
export function entrarNoJogoCodigo(codigo: string): string {
  return `${ENTRAR_NO_JOGO} · ${codigo}`;
}
export const ESCOLHA_O_AVATAR = "ESCOLHA O AVATAR";

export const ACOES_SOM = ["LIGAR SOM", "DESLIGAR SOM"] as const;
export const ESTADOS_SOM = ["SOM DESLIGADO", "SOM LIGADO"] as const;

export const OUTRA_PESSOA = {
  titulo: "Entrar como outra pessoa?",
  consequencia: "Este celular vai entrar como uma pessoa nova, em todos os jogos",
  confirmar: TROCAR,
} as const;

export const SAIR_JOGO = {
  titulo: "Sair do jogo?",
  consequencia: "Seu nome fica livre e você volta para a tela de entrar",
  confirmar: SAIR,
} as const;
