import type { MensagemCliente } from "@bdv/domain";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { RecusaContada } from "../conexao/useJogo.ts";

export type Escalacao = {
  /** Escala (no fim) ou tira um, e manda a escalação inteira nova. */
  mudar(id: string, ligado: boolean): void;
  /** Manda esta escalação inteira e a guarda como rascunho; devolve se saiu. */
  trocar(ids: readonly string[]): boolean;
  /** `trocar([])` (TROCAR JOGADORES). */
  limpar(): void;
};

type Rascunho = { ids: readonly string[]; marca: number };

function iguais(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/**
 * O rascunho de envio da escalação (spec §6.4, JOGADORES): a última enviada, enquanto o retrato
 * não a confirma, para dois cliques rápidos não se perderem. Some quando chega um retrato com a
 * mesma escalação, uma recusa nova depois do envio ou quando a conexão cai (o envio pode ter se
 * perdido). A tela desenha sempre a escalação do retrato; isto só decide de onde parte o próximo
 * envio. Mora na `TelaMesa`: o `BlocoRodada` (JOGAR SEM, TROCAR JOGADORES) usa o mesmo.
 */
export function useEscalacao(p: {
  escalacao: readonly string[];
  ultimaRecusa: RecusaContada | null;
  comandar(m: MensagemCliente): boolean;
  /** Sem conexão, o rascunho some. Omitido, conta como conectada. */
  conectada?: boolean;
}): Escalacao {
  const { escalacao, ultimaRecusa, conectada = true } = p;
  const atual = useRef(p);
  atual.current = p;
  const rascunho = useRef<Rascunho | null>(null);

  useEffect(() => {
    const r = rascunho.current;
    if (r === null) return;
    if (!conectada || iguais(r.ids, escalacao) || (ultimaRecusa?.n ?? 0) > r.marca)
      rascunho.current = null;
  }, [escalacao, ultimaRecusa, conectada]);

  const trocar = useCallback((ids: readonly string[]): boolean => {
    const { comandar, ultimaRecusa: recusa } = atual.current;
    const enviou = comandar({ tipo: "escalar", participacaoIds: [...ids] });
    if (enviou) rascunho.current = { ids: [...ids], marca: recusa?.n ?? 0 };
    return enviou;
  }, []);

  const mudar = useCallback(
    (id: string, ligado: boolean) => {
      const base = rascunho.current?.ids ?? atual.current.escalacao;
      const sem = base.filter((outro) => outro !== id);
      // Quem já estava fica no lugar dele; o novo vai para o fim.
      trocar(ligado ? (base.includes(id) ? base : [...sem, id]) : sem);
    },
    [trocar],
  );

  const limpar = useCallback(() => void trocar([]), [trocar]);

  return useMemo(() => ({ mudar, trocar, limpar }), [mudar, trocar, limpar]);
}
