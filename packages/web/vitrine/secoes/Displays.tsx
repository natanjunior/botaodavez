import { Bloco } from "@/componentes/Bloco";
import { DisplayCodigo, DisplayNumero, type LugarRotulo } from "@/componentes/Display";
import { Divisao } from "@/componentes/Divisao";
import { QrCode } from "@/componentes/QrCode";

const LUGARES: readonly { lugar: LugarRotulo; nome: string }[] = [
  { lugar: "fora", nome: "RÓTULO NO PLÁSTICO" },
  { lugar: "dentro", nome: "RÓTULO DENTRO" },
];

export function Displays() {
  return (
    <>
      <Bloco titulo="Uma informação">
        <div className="vt-pares">
          {LUGARES.map(({ lugar, nome }) => (
            <Divisao key={lugar} rotulo={nome}>
              <div className="vt-fileira" data-amostra={lugar}>
                <DisplayNumero valor="0,312" casas={4} rotulo="Segundos" lugarRotulo={lugar} />
                <DisplayNumero valor="3" casas={2} rotulo="Rodada" lugarRotulo={lugar} />
                <DisplayCodigo codigo="K7M4Q" lugarRotulo={lugar} />
                {/* Vazio: só os segmentos apagados. */}
                <DisplayNumero valor="" casas={4} rotulo="Segundos" lugarRotulo={lugar} />
              </div>
            </Divisao>
          ))}
        </div>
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
