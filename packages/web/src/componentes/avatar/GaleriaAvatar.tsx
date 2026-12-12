import { Tecla } from "../Tecla";
import { Avatar } from "./Avatar";
import { CREDITOS, type DadosAvatar, ESTILOS_AVATAR, estiloValido, NOME_ESTILO } from "./estilos";
import "./GaleriaAvatar.css";

export function GaleriaAvatar({
  valor,
  onMudar,
  sortear,
}: {
  valor: DadosAvatar;
  onMudar: (d: DadosAvatar) => void;
  sortear: () => string;
}) {
  const atual = estiloValido(valor.estilo);
  const credito = CREDITOS[atual];
  return (
    <div className="galeria">
      <div className="galeria-opcoes">
        {ESTILOS_AVATAR.map((estilo) => {
          const escolhido = estilo === atual;
          return (
            <button
              key={estilo}
              type="button"
              className="galeria-opcao"
              aria-pressed={escolhido}
              onClick={() => onMudar({ estilo, semente: valor.semente })}
            >
              <Avatar dados={{ estilo, semente: valor.semente }} tamanho={56} />
              <span className="galeria-nome">{NOME_ESTILO[estilo]}</span>
              {escolhido ? (
                <svg
                  className="galeria-visto"
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  aria-hidden="true"
                >
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              ) : null}
            </button>
          );
        })}
      </div>
      <Tecla
        className="galeria-sortear"
        onClick={() => onMudar({ estilo: atual, semente: sortear() })}
      >
        Sortear outro
      </Tecla>
      <p className="galeria-credito">
        Adaptado de{" "}
        <a href={credito.urlObra} target="_blank" rel="noreferrer noopener">
          {credito.obra}
        </a>
        , de {credito.autor}, licença{" "}
        <a href={credito.urlLicenca} target="_blank" rel="noreferrer noopener">
          {credito.licenca}
        </a>
        .
      </p>
    </div>
  );
}
