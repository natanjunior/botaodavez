import type { JogadorVisivel } from "@bdv/domain";
import { AcaoEstado } from "../componentes/AcaoEstado.tsx";
import { Avatar } from "../componentes/avatar/Avatar.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { LuzTexto } from "../componentes/LuzTexto.tsx";
import { ACOES_SOM, CODIGO_PEQUENO, ESTADOS_SOM } from "./textos.ts";
import "./jogador.css";

const AVATAR_CABECALHO = 40;

/**
 * O topo da tela do jogo (spec §6.3): nome do jogo, código pequeno, a minha luz e o mudo. A luz
 * vem da conexão (`aberta`), nunca do retrato: o servidor só vê o meu socket (D-34).
 */
export function CabecalhoJogo({
  nomeJogo,
  codigo,
  eu,
  conectado,
  mudo,
  setMudo,
}: {
  nomeJogo: string;
  codigo: string;
  eu: JogadorVisivel | null;
  conectado: boolean;
  mudo: boolean;
  setMudo(m: boolean): void;
}) {
  return (
    <Bloco titulo={nomeJogo} topo={<LuzTexto ligada={conectado} />}>
      <div className="jogador-cabecalho">
        <p className="jogador-codigo">
          <span className="sr-only">{`${CODIGO_PEQUENO} `}</span>
          {codigo}
        </p>
        {eu && (
          <p className="jogador-eu">
            <Avatar dados={eu.avatar} tamanho={AVATAR_CABECALHO} />
            <span className="jogador-eu-nome">{eu.nome}</span>
          </p>
        )}
        <AcaoEstado
          ligado={!mudo}
          acoes={ACOES_SOM}
          estados={ESTADOS_SOM}
          onMudar={(ligado) => setMudo(!ligado)}
        />
      </div>
    </Bloco>
  );
}
