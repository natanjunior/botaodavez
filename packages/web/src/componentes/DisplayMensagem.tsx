import { Avatar } from "./avatar/Avatar";
import type { DadosAvatar } from "./avatar/estilos";
import { Moldura } from "./Display";
import { Icone, type NomeIcone } from "./Icone";
import { ValorSegmentos } from "./Segmentos";
import { frase, useAnuncio } from "./useAnuncio";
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

/**
 * Uma frase grande. O leitor de tela anuncia título, apoio e valor quando aparecem e quando mudam,
 * também se a peça for montada já com eles: a região viva nasce vazia e recebe a frase logo depois.
 */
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
  const anuncio = useAnuncio(frase([titulo, apoio, valor]));
  return (
    <Moldura largo>
      <div className="mensagem">
        <span className="sr-only" role="status">
          {anuncio}
        </span>
        {/* Na tela desde o primeiro quadro; quem lê é a região viva, para não ouvir duas vezes. */}
        <div className={`mensagem-grade mensagem-${tom}`} aria-hidden="true">
          <div className="mensagem-figura">
            {avatar && <Avatar dados={avatar} tamanho={AVATAR_GRANDE} />}
            {/* esperando o organizador, o avatar fica sem o selo (spec R2 §5.10) */}
            {!(avatar && tom === "aguardando") && (
              <span className="mensagem-icone">
                <Icone nome={ICONE[tom]} tamanho={avatar ? 24 : 36} />
              </span>
            )}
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
