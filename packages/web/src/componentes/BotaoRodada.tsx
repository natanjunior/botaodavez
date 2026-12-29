import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from "react";
import "./BotaoRodada.css";

export type EstadoBotao =
  | "espera"
  | "amarelo"
  | "verde"
  | "apertou"
  | "queimou"
  | "venceu"
  | "perdeu"
  | "naoApertou"
  // Apagados, fora da minha rodada: sem toque e fora do Tab.
  | "aguarde"
  | "assistindo"
  | "parada";

type NomeSimbolo =
  | "pausa"
  | "bandeira"
  | "mao"
  | "seta"
  | "certo"
  | "x"
  | "estrela"
  | "relogio"
  | "olho"
  | "quadrado";

const APAGADOS: ReadonlySet<EstadoBotao> = new Set(["aguarde", "assistindo", "parada"]);

const ESTADOS: Record<EstadoBotao, { texto: string; simbolo: NomeSimbolo }> = {
  espera: { texto: "JÁ VAI COMEÇAR", simbolo: "pausa" },
  amarelo: { texto: "ESPERA", simbolo: "mao" },
  verde: { texto: "JÁ!", simbolo: "seta" },
  apertou: { texto: "APERTOU", simbolo: "certo" },
  queimou: { texto: "QUEIMOU!", simbolo: "x" },
  venceu: { texto: "VOCÊ GANHOU!", simbolo: "estrela" },
  perdeu: { texto: "PERDEU", simbolo: "bandeira" },
  naoApertou: { texto: "NÃO APERTOU", simbolo: "relogio" },
  aguarde: { texto: "AGUARDE", simbolo: "pausa" },
  assistindo: { texto: "ASSISTINDO", simbolo: "olho" },
  parada: { texto: "PARADA", simbolo: "quadrado" },
};

const TRACO: Record<NomeSimbolo, ReactNode> = {
  pausa: <path strokeWidth="4.6" d="M8 5.5v13M16 5.5v13" />,
  bandeira: (
    <>
      <path strokeWidth="2.8" d="M5 3.6v17" />
      <path fill="currentColor" strokeWidth="1.8" d="M5 4h14.5l-3.4 4.5 3.4 4.5H5z" />
    </>
  ),
  mao: (
    <>
      <path strokeWidth="2.6" d="M7.6 14V6M11.1 13V3M14.6 13V3.6M18.1 14V6.6M8 19l-5-5.6" />
      <path
        stroke="none"
        fill="currentColor"
        d="M6.3 12h13.1v3.5a7 7 0 0 1-7 7h-.6c-2.2 0-3.9-.9-5.2-2.5l-.3-4z"
      />
    </>
  ),
  seta: <path strokeWidth="3.4" d="M12 3v17M4.5 12.5L12 20l7.5-7.5" />,
  certo: <path strokeWidth="3.4" d="M4 12.5l5.5 5.5L20 7" />,
  x: <path strokeWidth="3.4" d="M5.5 5.5l13 13M18.5 5.5l-13 13" />,
  estrela: (
    <path
      fill="currentColor"
      d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.2-5.9 3.2 1.2-6.5-4.8-4.6 6.6-.9z"
    />
  ),
  relogio: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 6.5V12l3.8 2.2" />
    </>
  ),
  olho: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none" />
    </>
  ),
  quadrado: <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none" />,
};

function Simbolo({ nome }: { nome: NomeSimbolo }) {
  return (
    <svg
      className="botao-rodada-simbolo"
      data-simbolo={nome}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      {TRACO[nome]}
    </svg>
  );
}

/**
 * Vale o primeiro toque. Do amarelo ao verde é uma vez só, e a ref decide na hora: dois dedos
 * quase juntos chegam antes de o estado mudar.
 */
function useUmaVez(estado: EstadoBotao) {
  const usada = useRef(false);
  const anterior = useRef(estado);
  useLayoutEffect(() => {
    const mesmaVez = anterior.current === "amarelo" && estado === "verde";
    if (anterior.current !== estado && !mesmaVez) usada.current = false;
    anterior.current = estado;
  }, [estado]);
  return () => {
    if (usada.current) return false;
    usada.current = true;
    return true;
  };
}

/** Tracejado no amarelo e cheio no verde: a forma avisa a virada sem depender da cor. */
function Anel({ forma }: { forma: "tracejado" | "cheio" }) {
  return (
    <svg
      className={`botao-rodada-anel botao-rodada-anel-${forma}`}
      data-anel={forma}
      viewBox="0 0 100 100"
      aria-hidden="true"
    >
      <circle cx="50" cy="50" r="44" pathLength="120" />
    </svg>
  );
}

export function BotaoRodada({
  estado,
  rotulo,
  tabIndex,
  onApertar,
}: {
  estado: EstadoBotao;
  /** Troca o texto padrão do estado. */
  rotulo?: string;
  /**
   * -1 tira do Tab um botão que só está em exposição; o leitor de tela continua a achá-lo.
   * Nos apagados (AGUARDE, ASSISTINDO, PARADA) o padrão já é -1.
   */
  tabIndex?: number;
  /** Recebe o `timeStamp` do evento, na mesma base do `performance.now()`. */
  onApertar?: (instanteMs: number) => void;
}) {
  const { texto: textoPadrao, simbolo } = ESTADOS[estado];
  const texto = rotulo ?? textoPadrao;
  const responde = estado === "amarelo" || estado === "verde";
  const usarVez = useUmaVez(estado);

  // pointerdown e keydown, não click: o click só sai ao soltar e atrasaria a reação.
  function aoPressionarPonteiro(evento: PointerEvent<HTMLButtonElement>) {
    // Sem olhar isPrimary: com outro dedo parado na tela, o do botão é o segundo e também conta.
    if (!responde || evento.button !== 0 || !usarVez()) return;
    onApertar?.(evento.nativeEvent.timeStamp);
  }

  function aoPressionarTecla(evento: KeyboardEvent<HTMLButtonElement>) {
    if (evento.key !== " " && evento.key !== "Enter") return;
    // Antes de qualquer filtro: o espaço nunca pode rolar a página.
    evento.preventDefault();
    if (!responde || evento.repeat || !usarVez()) return;
    onApertar?.(evento.nativeEvent.timeStamp);
  }

  return (
    <div className="botao-rodada-caixa">
      {/* O botão é a moldura e nunca se mexe; quem afunda é a tampa.
          aria-disabled, e não disabled: o foco precisa continuar aqui até o verde. */}
      <button
        type="button"
        className={`botao-rodada botao-rodada-${estado}`}
        aria-disabled={!responde}
        tabIndex={tabIndex ?? (APAGADOS.has(estado) ? -1 : undefined)}
        onPointerDown={aoPressionarPonteiro}
        onKeyDown={aoPressionarTecla}
        onContextMenu={(evento) => evento.preventDefault()}
      >
        <span className="botao-rodada-luz" />
        <span className="botao-rodada-tampa">
          {/* Uma posição para cada forma: na virada o anel é trocado, e não reaproveitado com a animação. */}
          {estado === "amarelo" && <Anel forma="tracejado" />}
          {estado === "verde" && <Anel forma="cheio" />}
          <Simbolo nome={simbolo} />
          <span className="botao-rodada-texto">{texto}</span>
        </span>
      </button>
      <span className="botao-rodada-aviso" aria-live="assertive">
        {texto}
      </span>
    </div>
  );
}
