import { Avatar } from "./avatar/Avatar";
import type { DadosAvatar } from "./avatar/estilos";
import { Moldura } from "./Display";
import { Icone, type NomeIcone } from "./Icone";
import { ValorSegmentos } from "./Segmentos";
import "./DisplayMensagem.css";

export type TomMensagem = "aviso" | "vitoria" | "empate" | "semVencedor" | "parada" | "aguardando";

const ICONE: Record<TomMensagem, NomeIcone> = {
  aviso: "sino",
  vitoria: "trofeu",
  empate: "igual",
  semVencedor: "ninguem",
  parada: "parar",
  aguardando: "relogio",
};

const AVATAR_GRANDE = 88;

/** Uma frase grande. O leitor de tela anuncia o conteúdo quando ele muda. */
export function DisplayMensagem({
  tom,
  titulo,
  apoio,
  valor,
  avatar,
}: {
  tom: TomMensagem;
  titulo: string;
  apoio?: string;
  valor?: string;
  avatar?: DadosAvatar;
}) {
  return (
    <Moldura largo>
      <div className="mensagem" role="status">
        <div className={`mensagem-grade mensagem-${tom}`}>
          <div className="mensagem-figura">
            {avatar && <Avatar dados={avatar} tamanho={AVATAR_GRANDE} />}
            <span className="mensagem-icone">
              <Icone nome={ICONE[tom]} tamanho={avatar ? 24 : 36} />
            </span>
          </div>
          <div className="mensagem-texto">
            <p className="mensagem-titulo">{titulo}</p>
            {apoio && <p className="mensagem-apoio">{apoio}</p>}
          </div>
          {valor && (
            <p className="mensagem-valor">
              <ValorSegmentos valor={valor} />
            </p>
          )}
        </div>
      </div>
    </Moldura>
  );
}
