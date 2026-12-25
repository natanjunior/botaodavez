import { useEffect, useSyncExternalStore } from "react";
import { guardarMudo, lerMudo } from "./mudo.ts";
import { lerSonda } from "./sonda.ts";

export type Som = "escalado" | "queimou" | "ganhou";
export type Tocador = { tocar(som: Som): void; desbloquear(): void; retomar(): void };

type Nota = {
  onda: OscillatorType;
  /** Hz. */
  frequencia: number;
  /** Para onde a frequência desce até o fim da nota. */
  ate?: number;
  /** Segundos contados do começo do som. */
  inicio: number;
  fim: number;
};

/** Os timbres de programa de auditório (D-61, D-68): todos abaixo de 1 s. */
const TIMBRES: Record<Som, readonly Nota[]> = {
  escalado: [
    { onda: "square", frequencia: 523.25, inicio: 0, fim: 0.12 },
    { onda: "square", frequencia: 783.99, inicio: 0.12, fim: 0.3 },
  ],
  queimou: [{ onda: "sawtooth", frequencia: 220, ate: 110, inicio: 0, fim: 0.35 }],
  ganhou: [
    { onda: "triangle", frequencia: 523.25, inicio: 0, fim: 0.1 },
    { onda: "triangle", frequencia: 659.25, inicio: 0.1, fim: 0.2 },
    { onda: "triangle", frequencia: 783.99, inicio: 0.2, fim: 0.3 },
    { onda: "triangle", frequencia: 1046.5, inicio: 0.3, fim: 0.6 },
  ],
};

const VOLUME = 0.2;
const ATAQUE = 0.01;
/** A queda exponencial não chega a zero. */
const SILENCIO = 0.001;

function soar(contexto: AudioContext, nota: Nota, agora: number): void {
  const inicio = agora + nota.inicio;
  const fim = agora + nota.fim;
  const oscilador = contexto.createOscillator();
  const ganho = contexto.createGain();
  oscilador.type = nota.onda;
  oscilador.frequency.setValueAtTime(nota.frequencia, inicio);
  if (nota.ate !== undefined) oscilador.frequency.exponentialRampToValueAtTime(nota.ate, fim);
  ganho.gain.setValueAtTime(0, inicio);
  ganho.gain.linearRampToValueAtTime(VOLUME, inicio + ATAQUE);
  ganho.gain.exponentialRampToValueAtTime(SILENCIO, fim);
  oscilador.connect(ganho).connect(contexto.destination);
  oscilador.start(inicio);
  oscilador.stop(fim);
}

/**
 * Sons sintetizados com Web Audio, sem arquivos. Sem áudio no aparelho, ou antes do primeiro
 * gesto, não toca e não reclama (spec §6.9).
 */
export function criarTocador(p: { criarContexto?: () => AudioContext } = {}): Tocador {
  const criarContexto = p.criarContexto ?? (() => new AudioContext());
  let contexto: AudioContext | null = null;
  let semAudio = false;

  // o iPhone volta como `interrupted`, que o tipo não lista: vale qualquer estado fora `running`
  function retomar(): void {
    if (contexto === null || contexto.state === "running") return;
    contexto.resume().catch(() => {});
  }

  return {
    desbloquear() {
      if (contexto === null && !semAudio) {
        try {
          contexto = criarContexto();
        } catch {
          semAudio = true;
        }
      }
      retomar();
    },
    retomar,
    tocar(som) {
      if (contexto === null) return;
      if (contexto.state !== "running") {
        retomar();
        return;
      }
      const agora = contexto.currentTime;
      for (const nota of TIMBRES[som]) soar(contexto, nota, agora);
    },
  };
}

/**
 * O `pointerdown` de um dedo não dá ativação de usuário (só o do mouse): no toque quem destrava é
 * `pointerup`, `touchend` ou `click` (D-68).
 */
const GESTOS = ["pointerdown", "pointerup", "touchend", "click", "keydown"];

let daPagina: Tocador | null = null;

/**
 * Um tocador por página; instala o desbloqueio nos gestos e a retomada ao voltar a ficar visível.
 * Os ouvintes ficam: depois de uma interrupção, o próximo toque retoma o áudio.
 */
export function tocadorDaPagina(): Tocador {
  if (daPagina !== null) return daPagina;
  const tocador = criarTocador();
  for (const gesto of GESTOS) {
    document.addEventListener(gesto, () => tocador.desbloquear(), { capture: true, passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") tocador.retomar();
  });
  daPagina = tocador;
  return tocador;
}

/** Quem mostra o mudo: o cabeçalho e os módulos veem a mesma escolha. */
const ouvintesDoMudo = new Set<() => void>();

function assinarMudo(ouvinte: () => void): () => void {
  ouvintesDoMudo.add(ouvinte);
  return () => ouvintesDoMudo.delete(ouvinte);
}

function setMudo(mudo: boolean): void {
  guardarMudo(mudo);
  for (const ouvinte of ouvintesDoMudo) ouvinte();
}

function tocar(som: Som): void {
  if (lerMudo()) return;
  lerSonda()?.sons.push(som);
  tocadorDaPagina().tocar(som);
}

export function useSons(): { tocar(som: Som): void; mudo: boolean; setMudo(mudo: boolean): void } {
  const mudo = useSyncExternalStore(assinarMudo, () => lerMudo());
  // o desbloqueio precisa estar ouvindo antes do primeiro som
  useEffect(() => {
    tocadorDaPagina();
  }, []);
  return { tocar, mudo, setMudo };
}
