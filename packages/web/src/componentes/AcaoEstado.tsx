import { useId } from "react";
import { Tecla } from "./Tecla";
import { TextoFixo } from "./TextoFixo";
import "./AcaoEstado.css";

/**
 * A tecla diz o que ela faz e a etiqueta diz como está. O nome da tecla já muda, então não leva
 * aria-pressed: o estado é lido, e anunciado ao mudar, pelo texto que a descreve.
 */
export function AcaoEstado({
  ligado,
  acoes,
  estados,
  contexto,
  onMudar,
  disabled,
  motivo,
}: {
  ligado: boolean;
  acoes: readonly [ligar: string, desligar: string];
  estados: readonly [desligado: string, ligado: string];
  /** De quem é a ação ("Ana"): só para o leitor de tela, numa lista de teclas iguais. */
  contexto?: string | undefined;
  onMudar: (ligado: boolean) => void;
  disabled?: boolean | undefined;
  motivo?: string | undefined;
}) {
  const idEstado = useId();
  const lado = ligado ? 1 : 0;
  return (
    <div className={`acao-estado${ligado ? " acao-ligada" : ""}`}>
      <Tecla
        pressionada={ligado}
        disabled={disabled}
        motivo={motivo}
        aria-describedby={idEstado}
        onClick={() => onMudar(!ligado)}
      >
        <TextoFixo opcoes={acoes} atual={acoes[lado]} />
        {/* O espaço separa os dois no nome da tecla: "ESCALAR Ana". */}
        {contexto ? (
          <>
            {" "}
            <span className="sr-only">{contexto}</span>
          </>
        ) : null}
      </Tecla>
      {/* Fora do TextoFixo, que só esconde e mostra: a troca do texto é o que faz anunciar. */}
      <span id={idEstado} className="sr-only" role="status">
        {estados[lado]}
      </span>
      <span className="acao-etiqueta" aria-hidden="true">
        <TextoFixo opcoes={estados} atual={estados[lado]} />
      </span>
    </div>
  );
}
