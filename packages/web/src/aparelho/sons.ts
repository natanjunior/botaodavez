import { useEffect, useSyncExternalStore } from "react";
import { guardarMudo, lerMudo } from "./mudo.ts";
import { lerSonda } from "./sonda.ts";

export type Som = "escalado" | "queimou" | "ganhou" | "rufar" | "vitoria";
export type Tocador = {
  tocar(som: Som): void;
  desbloquear(): void;
  retomar(): void;
  /** O contexto existe e está `running`: o que tocar agora sai no alto-falante. */
  liberado(): boolean;
  /** Desbloqueia, espera o `resume()` e diz se ficou liberado; nunca rejeita. */
  liberar(): Promise<boolean>;
  /** Avisa a cada mudança de estado do contexto (inclusive o desbloqueio por um gesto qualquer). */
  assinar(ouvinte: () => void): () => void;
};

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

/** O rufar do telão: 24 batidas graves alternadas, uma a cada 1/16 s (~1,5 s, a pausa da revelação). */
const RUFAR: readonly Nota[] = Array.from({ length: 24 }, (_, i) => ({
  onda: "triangle" as const,
  frequencia: i % 2 === 0 ? 98 : 110,
  inicio: i * 0.0625,
  fim: i * 0.0625 + 0.05,
}));

/**
 * Os timbres de programa de auditório (D-61, D-68): os do celular abaixo de 1 s; o rufar e a
 * fanfarra da vitória, só do telão, perto de 1,5 s.
 */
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
  rufar: RUFAR,
  vitoria: [
    { onda: "square", frequencia: 523.25, inicio: 0, fim: 0.15 },
    { onda: "square", frequencia: 659.25, inicio: 0.15, fim: 0.3 },
    { onda: "square", frequencia: 783.99, inicio: 0.3, fim: 0.45 },
    { onda: "square", frequencia: 1046.5, inicio: 0.45, fim: 0.7 },
    { onda: "square", frequencia: 783.99, inicio: 0.7, fim: 0.8 },
    { onda: "square", frequencia: 1046.5, inicio: 0.8, fim: 1.4 },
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
  const ouvintes = new Set<() => void>();

  function avisar(): void {
    for (const ouvinte of ouvintes) ouvinte();
  }

  function liberado(): boolean {
    return contexto !== null && contexto.state === "running";
  }

  // o iPhone volta como `interrupted`, que o tipo não lista: vale qualquer estado fora `running`
  function retomar(): void {
    if (contexto === null || contexto.state === "running") return;
    contexto.resume().catch(() => {});
  }

  function desbloquear(): void {
    if (contexto === null && !semAudio) {
      try {
        contexto = criarContexto();
        contexto.onstatechange = avisar;
        avisar();
      } catch {
        semAudio = true;
      }
    }
    retomar();
  }

  return {
    desbloquear,
    retomar,
    liberado,
    async liberar() {
      desbloquear();
      if (contexto !== null && contexto.state !== "running") {
        try {
          await contexto.resume();
        } catch {
          // fora de um gesto válido o navegador recusa: continua bloqueado
        }
      }
      avisar();
      return liberado();
    },
    assinar(ouvinte) {
      ouvintes.add(ouvinte);
      return () => {
        ouvintes.delete(ouvinte);
      };
    },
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
let ouvindoGestos = false;

/** Os ouvintes são instalados uma vez e falam com o tocador da vez (o real ou o do teste). */
function ouvirGestos(): void {
  if (ouvindoGestos) return;
  ouvindoGestos = true;
  for (const gesto of GESTOS) {
    document.addEventListener(gesto, () => daPagina?.desbloquear(), {
      capture: true,
      passive: true,
    });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") daPagina?.retomar();
  });
}

/**
 * Um tocador por página; instala o desbloqueio nos gestos e a retomada ao voltar a ficar visível.
 * Os ouvintes ficam: depois de uma interrupção, o próximo toque retoma o áudio.
 */
export function tocadorDaPagina(): Tocador {
  if (daPagina === null) daPagina = criarTocador();
  ouvirGestos();
  return daPagina;
}

/** Só para testes (como o `trocarSessaoDaPagina`): `null` volta a criar o real na próxima chamada. */
export function trocarTocadorDaPagina(t: Tocador | null): void {
  daPagina = t;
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
  const tocador = tocadorDaPagina();
  const sonda = lerSonda();
  if (sonda !== undefined) {
    // o e2e prova que o som saiu com o áudio liberado (LIGAR SOM, CEN-53)
    sonda.sons.push(som);
    sonda.audio ??= [];
    sonda.audio.push(tocador.liberado() ? "liberado" : "bloqueado");
  }
  tocador.tocar(som);
}

export function useSons(): { tocar(som: Som): void; mudo: boolean; setMudo(mudo: boolean): void } {
  const mudo = useSyncExternalStore(assinarMudo, () => lerMudo());
  // o desbloqueio precisa estar ouvindo antes do primeiro som
  useEffect(() => {
    tocadorDaPagina();
  }, []);
  return { tocar, mudo, setMudo };
}

function assinarAudio(ouvinte: () => void): () => void {
  return tocadorDaPagina().assinar(ouvinte);
}

function liberarAudio(): void {
  void tocadorDaPagina().liberar();
}

/** Se o áudio da página está liberado; percebe qualquer gesto, não só a tecla LIGAR SOM. */
export function useAudioLiberado(): { liberado: boolean; liberar(): void } {
  const liberado = useSyncExternalStore(assinarAudio, () => tocadorDaPagina().liberado());
  return { liberado, liberar: liberarAudio };
}
