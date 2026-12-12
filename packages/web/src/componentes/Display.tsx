import "./Display.css";

/**
 * A DSEG7 não tem vírgula (o navegador cairia em outra fonte e o número
 * desalinharia), mas o ponto tem largura zero: o valor é desenhado com ponto
 * sobre o fantasma "8.888", e a vírgula fica só no rótulo acessível.
 */
function fantasmaNumerico(valor: string, casas: number): string {
  const indice = valor.indexOf(",");
  const decimais = indice === -1 ? 0 : valor.slice(indice + 1).replace(/\D/g, "").length;
  const digitos = "8".repeat(casas);
  if (decimais === 0 || decimais >= casas) return digitos;
  return `${digitos.slice(0, casas - decimais)}.${digitos.slice(casas - decimais)}`;
}

export function DisplayNumero({
  valor,
  casas,
  rotulo,
}: {
  valor: string;
  casas: number;
  rotulo: string;
}) {
  return (
    <div className="display">
      <span className="display-janela" role="img" aria-label={`${rotulo}: ${valor}`}>
        <span className="display-segmentos display-numero" aria-hidden="true">
          <span className="display-fantasma" data-segmentos={fantasmaNumerico(valor, casas)} />
          <span className="display-valor">{valor.replace(",", ".")}</span>
        </span>
      </span>
      <span className="display-rotulo" aria-hidden="true">
        {rotulo}
      </span>
    </div>
  );
}

export function DisplayCodigo({ codigo }: { codigo: string }) {
  return (
    <div className="display display-codigo-caixa">
      <span
        className="display-janela"
        role="img"
        aria-label={`Código do jogo: ${[...codigo].join(" ")}`}
      >
        <span className="display-segmentos display-codigo" aria-hidden="true">
          <span className="display-fantasma" data-segmentos={"~".repeat(codigo.length)} />
          <span className="display-valor">{codigo}</span>
        </span>
      </span>
      <span className="codigo-legivel">{codigo}</span>
    </div>
  );
}
