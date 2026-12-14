import { type ClipboardEvent, type MouseEvent, useLayoutEffect, useRef, useState } from "react";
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

  // Colar ou mudar por fora move o cursor sem avisar: confere a cada valor novo.
  // biome-ignore lint/correctness/useExhaustiveDependencies: o valor é o gatilho
  useLayoutEffect(() => {
    const atual = campo.current;
    if (atual && atual === document.activeElement) setSelecao(lerSelecao(atual));
  }, [valor]);

  /** O React nem sempre avisa (onSelect) quando a seleção muda por código. */
  function mover(alvo: HTMLInputElement, inicio: number, fim: number) {
    alvo.setSelectionRange(inicio, fim);
    setSelecao({ inicio, fim });
  }
  function aoDigitar(alvo: HTMLInputElement) {
    const codigo = limparCodigo(alvo.value);
    const antes = alvo.value.slice(0, alvo.selectionStart ?? alvo.value.length);
    const cursor = limparCodigo(antes).length;
    // Grava o texto limpo já aqui: se o React o reescrevesse depois, o cursor iria para o fim.
    if (alvo.value !== codigo) alvo.value = codigo;
    mover(alvo, cursor, cursor);
    if (codigo !== valor) onMudar(codigo);
  }
  function aoColar(evento: ClipboardEvent) {
    // Um código inteiro troca o que havia; um pedaço entra onde o cursor está.
    const colado = limparCodigo(evento.clipboardData.getData("text"));
    if (colado.length < CASAS.length) return;
    evento.preventDefault();
    if (colado !== valor) onMudar(colado);
  }
  /**
   * As letras de verdade não ficam embaixo das casas: o toque escolhe pela posição. Numa casa
   * cheia, marca a letra dela, para apagar ou trocar; depois do texto, vai para o fim.
   */
  function aoTocar({
    currentTarget: alvo,
    clientX,
    clientY,
    detail,
  }: MouseEvent<HTMLInputElement>) {
    const { left, top, width, height } = alvo.getBoundingClientRect();
    // Clique no rótulo também chega aqui, de fora do campo; o duplo marca tudo, como de costume.
    const dentro =
      clientX >= left && clientX < left + width && clientY >= top && clientY < top + height;
    if (!dentro || detail > 1) return;
    const casa = Math.floor(((clientX - left) / width) * CASAS.length);
    mover(alvo, Math.min(casa, valor.length), Math.min(casa + 1, valor.length));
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
            onChange={(evento) => aoDigitar(evento.currentTarget)}
            onPaste={aoColar}
            onFocus={(evento) => setSelecao(lerSelecao(evento.currentTarget))}
            onSelect={(evento) => setSelecao(lerSelecao(evento.currentTarget))}
            onBlur={() => setSelecao(null)}
            onClick={aoTocar}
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
