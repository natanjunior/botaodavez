/** Os textos das telas do organizador (spec E5). */

import type { ErroApi } from "./api.ts";

const ERROS_API: Record<Exclude<ErroApi, "semSessao" | "confirmacao">, string> = {
  bancoIndisponivel: "O banco está em pausa. Reative o projeto no Supabase e tente de novo.",
  semCodigo: "Não deu para criar o jogo agora. Tenta de novo.",
  limite: "Muitos pedidos seguidos. Espera um pouco.",
  outro: "Algo deu errado. Tenta de novo.",
};

export function textoDoErroApi(erro: Exclude<ErroApi, "semSessao" | "confirmacao">): string {
  return ERROS_API[erro];
}

export const NOME_MUDOU = "O nome desse jogo mudou. Confira e tente de novo.";
