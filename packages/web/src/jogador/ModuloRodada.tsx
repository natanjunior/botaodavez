import type { Retrato, RodadaVisivel } from "@bdv/domain";
import { useLayoutEffect, useRef } from "react";
import type { Som } from "../aparelho/sons.ts";
import { Bloco } from "../componentes/Bloco.tsx";
import { BotaoRodada } from "../componentes/BotaoRodada.tsx";
import { DisplayNumero } from "../componentes/Display.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import type { Jogo } from "../conexao/useJogo.ts";
import { emSegundos } from "./formato.ts";
import { FORA_DESTA, FORA_DESTA_APOIO, MEU_TEMPO, rodadaN } from "./textos.ts";
import { useRodadaJogador } from "./useRodadaJogador.ts";

/** O retrato `jogo` de quem está numa rodada: com rodada e com `eu`. */
export type RetratoNaRodada = Extract<Retrato, { tipo: "jogo" }> & {
  eu: string;
  rodada: RodadaVisivel;
};

/** `"10,000"` (o limite do verde) cabe em 5 casas. */
const CASAS_TEMPO = 5;

/**
 * A rodada em que eu jogo (spec §6.6). Montado com `key={rodada.id}`: uma rodada nova recomeça a
 * trava de primeiro toque e os timers. É o único dono da fase local: o verde redesenha só ele.
 */
export function ModuloRodada({
  codigo,
  retrato,
  conexaoN,
  foraDesta,
  jogo,
  tocar,
}: {
  codigo: string;
  retrato: RetratoNaRodada;
  conexaoN: number;
  foraDesta: boolean;
  jogo: Pick<Jogo, "enviar" | "ultimaRecusa">;
  tocar(som: Som): void;
}) {
  const rodada = useRodadaJogador({
    codigo,
    rodada: retrato.rodada,
    eu: retrato.eu,
    conexaoN,
    foraDesta,
    enviar: jogo.enviar,
    ultimaRecusa: jogo.ultimaRecusa,
    tocar,
  });

  // o `BotaoRodada` não repassa `ref`: o foco acha o botão pela caixa em volta (§6.13)
  const caixa = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    caixa.current?.querySelector<HTMLButtonElement>("button.botao-rodada")?.focus();
  }, []);

  // §6.4 regra 1: só sem resposta minha no servidor; com ela, o APERTOU do servidor basta (§6.6)
  const semResposta = retrato.rodada.respostas[retrato.eu] === undefined;

  return (
    <Bloco titulo={rodadaN(retrato.rodada.numero)}>
      {foraDesta && semResposta && (
        <DisplayMensagem tom="aguardando" titulo={FORA_DESTA} apoio={FORA_DESTA_APOIO} />
      )}
      <div ref={caixa}>
        <BotaoRodada estado={rodada.estado} onApertar={rodada.apertar} />
      </div>
      <DisplayNumero rotulo={MEU_TEMPO} casas={CASAS_TEMPO} valor={emSegundos(rodada.tempoMs)} />
    </Bloco>
  );
}
