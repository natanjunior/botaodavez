import type { Ref } from "react";
import { Avatar } from "../componentes/avatar/Avatar.tsx";
import type { DadosAvatar } from "../componentes/avatar/estilos.ts";
import { menuDe, NOME_PRODUTO } from "./textos.ts";
import "./BarraTopo.css";

/** O avatar dentro da tecla de 44 px. */
const AVATAR_BARRA = 36;

/**
 * A barra do topo do celular (spec R1 §7.4, D-99a): "Botão da Vez" à esquerda, que é o `h1` da
 * página, e, quando a pessoa está no jogo, a tecla do avatar à direita, que abre o painel.
 */
export function BarraTopo({
  eu,
  aoAbrirMenu,
  refAvatar,
  aberto = false,
}: {
  eu: { nome: string; avatar: DadosAvatar } | null;
  aoAbrirMenu?: () => void;
  refAvatar?: Ref<HTMLButtonElement>;
  aberto?: boolean;
}) {
  return (
    <header className="barra-topo">
      <h1 className="barra-topo-titulo">{NOME_PRODUTO}</h1>
      {eu && (
        <button
          ref={refAvatar}
          type="button"
          className="barra-topo-avatar"
          aria-label={menuDe(eu.nome)}
          aria-haspopup="dialog"
          aria-expanded={aberto}
          onClick={aoAbrirMenu}
        >
          <Avatar dados={eu.avatar} tamanho={AVATAR_BARRA} />
        </button>
      )}
    </header>
  );
}
