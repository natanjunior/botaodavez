import { Bloco } from "@/componentes/Bloco";
import { DisplayCodigo, DisplayNumero } from "@/componentes/Display";
import { Divisao } from "@/componentes/Divisao";
import { QrCode } from "@/componentes/QrCode";

const CORPOS = [
  { corpo: "bege", nome: "Bege" },
  { corpo: "chumbo", nome: "Chumbo" },
] as const;

/** A vírgula é o ponto da DSEG7 com a cauda desenhada; o fantasma tem a cauda apagada. */
function VirgulaNosDoisCorpos() {
  return (
    <div className="vt-corpos">
      {CORPOS.map(({ corpo, nome }) => (
        <div key={corpo} className="vt-corpo" data-corpo={corpo} data-amostra="virgula">
          <p className="vt-nome">{nome}</p>
          <div className="vt-estados">
            <DisplayNumero valor="0,312" casas={4} rotulo="Segundos" />
            <DisplayNumero valor="10,000" casas={5} rotulo="Segundos" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Displays() {
  return (
    <>
      <Bloco titulo="Uma informação">
        <div className="vt-pares">
          <Divisao rotulo="COM VALOR">
            <div className="vt-fileira">
              <DisplayNumero valor="0,312" casas={4} rotulo="Segundos" />
              <DisplayNumero valor="3" casas={2} rotulo="Rodada" />
              <DisplayCodigo codigo="K7M4Q" />
            </div>
          </Divisao>
          <Divisao rotulo="VAZIO">
            <div className="vt-fileira">
              <DisplayNumero valor="" casas={4} rotulo="Segundos" />
              <DisplayNumero valor="" casas={2} rotulo="Rodada" />
              <DisplayCodigo codigo="" />
            </div>
          </Divisao>
        </div>
      </Bloco>

      <Bloco titulo="Vírgula">
        <VirgulaNosDoisCorpos />
      </Bloco>

      <Bloco titulo="QR code">
        <div className="vt-fileira vt-meio">
          <QrCode valor="https://exemplo.invalid/K7M4Q" rotulo="QR code para entrar no jogo" />
          <p>Escuro sobre claro nos dois temas, para a câmera ler. O endereço é de exemplo.</p>
        </div>
      </Bloco>
    </>
  );
}
