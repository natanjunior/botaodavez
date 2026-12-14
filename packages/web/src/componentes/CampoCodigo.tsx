import { type ClipboardEvent, useLayoutEffect, useRef, useState } from "react";
import { Campo } from "./Campo";
import "./CampoCodigo.css";

const CASAS = [0, 1, 2, 3, 4] as const;

/** CEN-08: maiúsculas, só A-Z e 0-9, 5 caracteres. */
export function limparCodigo(texto: string): string {
  return texto
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, CASAS.length);
}

type Selecao = { inicio: number; fim: number };

function lerSelecao(campo: HTMLInputElement): Selecao {
  const fim = campo.selectionEnd ?? campo.value.length;
  return { inicio: campo.selectionStart ?? fim, fim };
}

/** Um campo só sobre cinco casas desenhadas: colar, apagar e leitor de tela são os do navegador. */
export function CampoCodigo({
  rotulo,
  valor,
  onMudar,
  erro,
  disabled,
}: {
  rotulo: string;
  valor: string;
  onMudar: (codigo: string) => void;
  erro?: string | undefined;
  disabled?: boolean | undefined;
}) {
  /** `null` quando o campo está sem foco. */
  const [selecao, setSelecao] = useState<Selecao | null>(null);

  const campo = useRef<HTMLInputElement>(null);

  // Digitar move o cursor sem avisar em todo teclado: confere a cada valor novo.
  // biome-ignore lint/correctness/useExhaustiveDependencies: o valor é o gatilho
  useLayoutEffect(() => {
    const atual = campo.current;
    if (atual && atual === document.activeElement) setSelecao(lerSelecao(atual));
  }, [valor]);

  function mudar(texto: string) {
    const codigo = limparCodigo(texto);
    if (codigo !== valor) onMudar(codigo);
  }
  function aoColar(evento: ClipboardEvent) {
    // Um código inteiro troca o que havia; um pedaço entra onde o cursor está.
    const colado = limparCodigo(evento.clipboardData.getData("text"));
    if (colado.length < CASAS.length) return;
    evento.preventDefault();
    mudar(colado);
  }
  function classe(casa: number): string {
    if (!selecao) return "codigo-casa";
    const inicio = Math.min(selecao.inicio, valor.length);
    return [
      "codigo-casa",
      casa === Math.min(inicio, CASAS.length - 1) && "codigo-atual",
      inicio === CASAS.length && "codigo-fim",
      casa >= inicio && casa < Math.min(selecao.fim, valor.length) && "codigo-marcada",
    ]
      .filter(Boolean)
      .join(" ");
  }

  return (
    <Campo rotulo={rotulo} erro={erro}>
      {(ligacao) => (
        <div className="codigo">
          {/* Sem maxLength: cortaria " k7m4q " antes da limpeza. */}
          <input
            {...ligacao}
            ref={campo}
            type="text"
            className="codigo-entrada"
            value={valor}
            disabled={disabled}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            onChange={(evento) => mudar(evento.target.value)}
            onPaste={aoColar}
            onFocus={(evento) => setSelecao(lerSelecao(evento.currentTarget))}
            onSelect={(evento) => setSelecao(lerSelecao(evento.currentTarget))}
            onBlur={() => setSelecao(null)}
            onClick={({ currentTarget: alvo }) => {
              // As letras de verdade não ficam embaixo das casas: o toque leva sempre ao fim.
              const { inicio, fim } = lerSelecao(alvo);
              if (inicio === fim) alvo.setSelectionRange(alvo.value.length, alvo.value.length);
            }}
          />
          {CASAS.map((casa) => (
            <span key={casa} className={classe(casa)} aria-hidden="true">
              {valor[casa]}
            </span>
          ))}
        </div>
      )}
    </Campo>
  );
}
