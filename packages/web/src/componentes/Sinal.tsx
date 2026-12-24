import { Icone, type NomeIcone } from "./Icone";
import "./Sinal.css";

export type TipoSinal =
  | "online"
  | "segundoPlano"
  | "reconectando"
  | "offline"
  | "apertou"
  | "aguardando"
  | "queimou"
  | "naoApertou";

export const TEXTO_SINAL: Record<TipoSinal, string> = {
  online: "Online",
  segundoPlano: "Tela apagada",
  reconectando: "Reconectando",
  offline: "Offline",
  apertou: "Já apertou",
  aguardando: "Aguardando",
  queimou: "Queimou",
  naoApertou: "Não apertou",
};

/** Aceso é uma pastilha cheia com o desenho escuro; apagado é só o contorno. */
type Luz = "verde" | "ambar" | "vermelho" | "apagado";

/** Cada sinal tem desenho próprio, para não depender só da cor. */
const DESENHO: Record<TipoSinal, { icone: NomeIcone; luz: Luz }> = {
  online: { icone: "comSinal", luz: "verde" },
  segundoPlano: { icone: "celular", luz: "ambar" },
  reconectando: { icone: "girar", luz: "ambar" },
  offline: { icone: "semSinal", luz: "apagado" },
  apertou: { icone: "certo", luz: "verde" },
  aguardando: { icone: "relogio", luz: "apagado" },
  queimou: { icone: "chama", luz: "vermelho" },
  naoApertou: { icone: "fechar", luz: "apagado" },
};

/** Feito para o vidro escuro do display. */
export function Sinal({ tipo, comTexto }: { tipo: TipoSinal; comTexto?: boolean }) {
  const { icone, luz } = DESENHO[tipo];
  const texto = TEXTO_SINAL[tipo];
  const classe = `sinal-luz sinal-${luz}`;
  const desenho = <Icone nome={icone} tamanho={16} />;
  if (!comTexto) {
    return (
      <span className="sinal">
        <span className={classe} data-forma={icone} role="img" aria-label={texto}>
          {desenho}
        </span>
      </span>
    );
  }
  return (
    <span className="sinal">
      <span className={classe} data-forma={icone} aria-hidden="true">
        {desenho}
      </span>
      <span className="sinal-texto">{texto}</span>
    </span>
  );
}
