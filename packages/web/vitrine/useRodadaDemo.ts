import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { EstadoBotao } from "@/componentes/BotaoRodada";

const AMARELO_MIN_MS = 1500;
const AMARELO_FAIXA_MS = 2000;
const LIMITE_VERDE_MS = 10_000;

type Rodada = { estado: EstadoBotao; tempoMs: number | null };

export function useRodadaDemo({ sorteio = Math.random }: { sorteio?: () => number } = {}) {
  const [rodada, setRodada] = useState<Rodada>({ estado: "espera", tempoMs: null });
  // O estado do React só muda no próximo desenho; a ref decide na hora do toque.
  const estadoAtual = useRef<EstadoBotao>("espera");
  const inicioVerde = useRef(0);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const quadro = useRef(0);

  const limpar = useCallback(() => {
    clearTimeout(espera.current);
    cancelAnimationFrame(quadro.current);
  }, []);

  const mudar = useCallback((estado: EstadoBotao, tempoMs: number | null = null) => {
    estadoAtual.current = estado;
    setRodada({ estado, tempoMs });
  }, []);

  useEffect(() => limpar, [limpar]);

  function jogar() {
    if (estadoAtual.current === "amarelo" || estadoAtual.current === "verde") return;
    limpar();
    mudar("amarelo");
    espera.current = setTimeout(
      () => {
        quadro.current = requestAnimationFrame((instante) => {
          inicioVerde.current = instante;
          // Sem o flushSync o verde poderia ser pintado só no quadro seguinte ao do relógio.
          flushSync(() => mudar("verde"));
          espera.current = setTimeout(() => mudar("naoApertou"), LIMITE_VERDE_MS);
        });
      },
      AMARELO_MIN_MS + sorteio() * AMARELO_FAIXA_MS,
    );
  }

  function apertar(instanteMs: number) {
    if (estadoAtual.current === "amarelo") {
      limpar();
      mudar("queimou");
    } else if (estadoAtual.current === "verde") {
      limpar();
      mudar("venceu", Math.max(0, Math.round(instanteMs - inicioVerde.current)));
    }
  }

  return { ...rodada, jogar, apertar };
}
