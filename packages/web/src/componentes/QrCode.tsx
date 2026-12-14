import { encode } from "uqr";
import "./QrCode.css";

/** Um traço por sequência escura de cada linha: um caminho só, em vez de centenas de quadrados. */
function tracar(modulos: readonly (readonly boolean[])[]): string {
  let d = "";
  modulos.forEach((linha, y) => {
    for (let x = 0; x < linha.length; x++) {
      const inicio = x;
      while (linha[x]) x++;
      if (x > inicio) d += `M${inicio} ${y}h${x - inicio}v1h-${x - inicio}z`;
    }
  });
  return d;
}

/** Gerado no aparelho. Escuro sobre claro nos dois temas, com os 4 módulos de margem da norma. */
export function QrCode({
  valor,
  rotulo,
  tamanho = 200,
}: {
  valor: string;
  rotulo: string;
  tamanho?: number;
}) {
  const { size, data } = encode(valor, { border: 4 });
  return (
    <span className="qr">
      <svg
        className="qr-codigo"
        role="img"
        aria-label={rotulo}
        width={tamanho}
        height={tamanho}
        viewBox={`0 0 ${size} ${size}`}
        shapeRendering="crispEdges"
      >
        <path className="qr-modulos" d={tracar(data)} />
      </svg>
    </span>
  );
}
