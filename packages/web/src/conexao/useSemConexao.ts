import { useCallback, useEffect, useRef, useState } from "react";
import { useOnline } from "../aparelho/useOnline.ts";
import {
  ESPERA_DA_RESPOSTA_MS,
  type MotivoSemConexao,
  motivoSemConexao,
  PRAZO_SEM_RETRATO_MS,
} from "./semConexao.ts";
import type { Jogo } from "./useJogo.ts";

export type SemConexao = {
  /** Por que a T11 aparece, ou `null` (ver `motivoSemConexao`). */
  motivo: MotivoSemConexao | null;
  /** A TENTAR AGORA agiu e a conexão ainda não mudou: a tecla fica carregando. */
  tentando: boolean;
  tentarAgora(): void;
  /** O fim da espera de um 4429 em curso: a TENTAR AGORA fica travada até lá. */
  limiteAte: number | null;
};

/**
 * A T11 das telas com jogo (spec E6 §6.6, D-87). O prazo de 10 s conta do `inicioSemRetrato` (a
 * montagem ou o último `reabrir`) até o primeiro retrato, nunca do `onopen`: no N1 o socket abre e
 * cai sem retrato, e o `reabrir` depois de muito tempo na tela não pode mostrar a T11 na hora.
 *
 * A TENTAR AGORA que agiu fica carregando até a próxima mudança da conexão (`mudancas` sobe também
 * quando a tentativa cai de novo com o mesmo código), o primeiro retrato ou `ESPERA_DA_RESPOSTA_MS`;
 * a que não agiu (tentativa em curso, espera do 4429, suspensa) nem liga o carregando.
 */
export function useSemConexao(
  jogo: Pick<
    Jogo,
    | "retrato"
    | "precisaAtualizar"
    | "estado"
    | "fechamento"
    | "tentarAgora"
    | "esperaLimiteAte"
    | "mudancas"
    | "inicioSemRetrato"
  >,
): SemConexao {
  const online = useOnline();
  const temRetrato = jogo.retrato !== null;
  const { inicioSemRetrato, mudancas } = jogo;

  /** O `inicioSemRetrato` cujo prazo já venceu: o `reabrir` troca o início, e o prazo recomeça. */
  const [vencidoDe, setVencidoDe] = useState<number | null>(null);
  useEffect(() => {
    if (temRetrato) return;
    const falta = inicioSemRetrato + PRAZO_SEM_RETRATO_MS - Date.now();
    if (falta <= 0) {
      setVencidoDe(inicioSemRetrato);
      return;
    }
    const relogio = setTimeout(() => setVencidoDe(inicioSemRetrato), falta);
    return () => clearTimeout(relogio);
  }, [temRetrato, inicioSemRetrato]);
  const passouPrazo = !temRetrato && vencidoDe === inicioSemRetrato;

  /** O `mudancas` no instante da TENTAR AGORA que agiu; `null` sem tentativa em curso. */
  const [tentativaEm, setTentativaEm] = useState<number | null>(null);
  const mudancasAgora = useRef(mudancas);
  mudancasAgora.current = mudancas;
  const tentarDoJogo = useRef(jogo.tentarAgora);
  tentarDoJogo.current = jogo.tentarAgora;

  useEffect(() => {
    if (tentativaEm === null) return;
    const teto = setTimeout(() => setTentativaEm(null), ESPERA_DA_RESPOSTA_MS);
    return () => clearTimeout(teto);
  }, [tentativaEm]);
  // a conexão mudou ou o retrato chegou: a tentativa acabou
  const tentando = tentativaEm !== null && tentativaEm === mudancas && !temRetrato;
  useEffect(() => {
    if (tentativaEm !== null && !tentando) setTentativaEm(null);
  }, [tentativaEm, tentando]);

  const tentarAgora = useCallback(() => {
    if (tentarDoJogo.current()) setTentativaEm(mudancasAgora.current);
  }, []);

  const motivo = motivoSemConexao({
    temRetrato,
    precisaAtualizar: jogo.precisaAtualizar,
    fechada: jogo.estado === "fechada",
    online,
    passouPrazo,
    ultimoFechamento: jogo.fechamento,
  });

  return { motivo, tentando, tentarAgora, limiteAte: jogo.esperaLimiteAte };
}
