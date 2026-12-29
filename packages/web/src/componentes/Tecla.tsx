import { type ComponentProps, type MouseEvent, type ReactNode, useId } from "react";
import { focar } from "./foco";
import "./Tecla.css";

/** `perigo`: contorno e texto em `--erro`, sem preenchimento colorido (ENCERRAR JOGO). */
export type CorTecla = "laranja" | "preta" | "cinzaEscura" | "cinzaClara" | "branca" | "perigo";
/** 44, 56 e 72 px. */
export type AlturaTecla = "p" | "m" | "g";

type Aparencia = {
  cor?: CorTecla;
  altura?: AlturaTecla;
  /** Só visual: quem usa define o atributo ARIA (aria-pressed, aria-checked…). */
  pressionada?: boolean;
  /** Sem relevo e sem a cor da ação, em qualquer cor. A `Tecla` liga sozinha quando trava. */
  travada?: boolean;
  className?: string;
};

export type PropsTecla = ComponentProps<"button"> &
  Aparencia & {
    carregando?: boolean;
    /** Trava a tecla e explica por quê, logo abaixo dela. */
    motivo?: string | undefined;
  };

const CLASSE_COR: Record<CorTecla, string> = {
  laranja: "tecla-laranja",
  preta: "tecla-preta",
  cinzaEscura: "tecla-cinza-escura",
  cinzaClara: "tecla-cinza-clara",
  branca: "tecla-branca",
  perigo: "tecla-perigo",
};

/**
 * Para dar a aparência de tecla a um <button> de outra peça (um item do Radix, por exemplo):
 * estas classes nele e o conteúdo dentro de <TampaTecla>.
 */
export function classesTecla({
  cor = "preta",
  altura = "m",
  pressionada = false,
  travada = false,
  className,
}: Aparencia = {}): string {
  return [
    "tecla",
    CLASSE_COR[cor],
    `tecla-${altura}`,
    pressionada && "tecla-pressionada",
    travada && "tecla-travada",
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

/** A parte que afunda. O botão em volta é o recorte preto, que fica parado. */
export function TampaTecla({ children }: { children: ReactNode }) {
  return <span className="tecla-tampa">{children}</span>;
}

export function Tecla({
  cor = "preta",
  altura = "m",
  pressionada = false,
  carregando = false,
  motivo,
  className = "",
  type = "button",
  onClick,
  children,
  disabled,
  "aria-disabled": ariaDisabled,
  "aria-describedby": descricao,
  ...resto
}: PropsTecla) {
  const idMotivo = useId();
  const travada = Boolean(motivo) || carregando || ariaDisabled === true || ariaDisabled === "true";

  function aoClicar(evento: MouseEvent<HTMLButtonElement>) {
    // O Safari não foca botão ao tocar, e uma janela aberta aqui não saberia para onde voltar.
    // Só clique de ponteiro: o Enter num campo também clica na tecla de envio (detail 0), e o
    // cursor tem de continuar no campo.
    if (evento.detail > 0) focar(evento.currentTarget);
    if (travada) {
      // Também segura o envio do formulário e o clique de quem está em volta.
      evento.preventDefault();
      evento.stopPropagation();
      return;
    }
    onClick?.(evento);
  }

  // O botão é sempre o primeiro filho: destravar não o recria, e o foco fica nele.
  return (
    <>
      <button
        {...resto}
        type={type}
        disabled={disabled}
        className={classesTecla({
          cor,
          altura,
          pressionada,
          // Carregando também trava, mas fica com a cara dela (os três pontos).
          travada: (travada || Boolean(disabled)) && !carregando,
          className,
        })}
        aria-disabled={travada || undefined}
        aria-busy={carregando || undefined}
        aria-describedby={[descricao, motivo && idMotivo].filter(Boolean).join(" ") || undefined}
        onClick={aoClicar}
      >
        <TampaTecla>{children}</TampaTecla>
      </button>
      {motivo ? (
        <span id={idMotivo} className="tecla-motivo">
          {motivo}
        </span>
      ) : null}
    </>
  );
}
