import { Avatar } from "./avatar/Avatar";
import type { DadosAvatar } from "./avatar/estilos";
import { type EstadoLed, Led, TEXTO_LED } from "./Led";
import { Tecla } from "./Tecla";
import "./TeclaJogador.css";

/** Nome e presença formam o nome acessível; "ESCALADO" é visual e o estado vai em aria-pressed. */
export function TeclaJogador({
  nome,
  avatar,
  presenca,
  escalado,
  onAlternar,
}: {
  nome: string;
  avatar: DadosAvatar;
  presenca: EstadoLed;
  escalado: boolean;
  onAlternar: () => void;
}) {
  return (
    <Tecla
      className={`tecla-jogador${escalado ? " tecla-jogador-escalado" : ""}`}
      aria-pressed={escalado}
      aria-label={`${nome}, ${TEXTO_LED[presenca]}`}
      title={nome}
      onClick={onAlternar}
    >
      <span className="tj-topo">
        <Avatar dados={avatar} tamanho={40} />
        <Led estado={presenca} />
      </span>
      <span className="tj-nome">{nome}</span>
      {escalado ? (
        <span className="tj-escalado" aria-hidden="true">
          ESCALADO
        </span>
      ) : null}
    </Tecla>
  );
}
