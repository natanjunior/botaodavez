import { type ComponentProps, type MouseEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Campo } from "./Campo";
import { focar } from "./foco";
import { TeclaIcone } from "./TeclaIcone";
import "./CampoTexto.css";

type PropsCampoTexto = Omit<ComponentProps<"input">, "type"> & {
  rotulo: string;
  tipo?: "text" | "email" | "password";
  ajuda?: string | undefined;
  erro?: string | undefined;
};

/** Endereço e senha: o celular não corrige nem põe maiúscula, nem com a senha à mostra. */
const SEM_CORRECAO = { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;

export function CampoTexto({
  rotulo,
  tipo = "text",
  ajuda,
  erro,
  id,
  className,
  "aria-describedby": descricao,
  ...resto
}: PropsCampoTexto) {
  const [mostrar, setMostrar] = useState(false);
  const digitando = useRef<HTMLInputElement | null>(null);
  const senha = tipo === "password";

  /** Quem está digitando não perde o campo ao tocar no olho, e o teclado do celular não fecha. */
  function aoEncostar(evento: MouseEvent<HTMLButtonElement>) {
    const campo = evento.currentTarget.parentElement?.querySelector("input") ?? null;
    digitando.current = campo === document.activeElement ? campo : null;
    if (digitando.current) evento.preventDefault();
  }
  function alternar() {
    const campo = digitando.current;
    digitando.current = null;
    const [inicio, fim] = [campo?.selectionStart ?? null, campo?.selectionEnd ?? null];
    // Trocar o tipo do campo pode mandar o cursor para o começo. Repor na hora, e não no quadro
    // seguinte: num aparelho lento, ele voltaria para o meio do que já foi digitado.
    flushSync(() => setMostrar(!mostrar));
    if (!campo) return;
    focar(campo);
    campo.setSelectionRange(inicio, fim);
  }

  return (
    <Campo id={id} rotulo={rotulo} ajuda={ajuda} erro={erro} descricao={descricao}>
      {(ligacao) => (
        <div className="campo-linha">
          <input
            {...(tipo !== "text" && SEM_CORRECAO)}
            {...resto}
            {...ligacao}
            aria-invalid={erro ? true : resto["aria-invalid"]}
            type={senha && mostrar ? "text" : tipo}
            className={["campo-entrada", className].filter(Boolean).join(" ")}
          />
          {senha && (
            <TeclaIcone
              cor="branca"
              icone={mostrar ? "esconder" : "ver"}
              rotulo={mostrar ? "Esconder senha" : "Mostrar senha"}
              disabled={resto.disabled}
              onMouseDown={aoEncostar}
              onClick={alternar}
            />
          )}
        </div>
      )}
    </Campo>
  );
}
