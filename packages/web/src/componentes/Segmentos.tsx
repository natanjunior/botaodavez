import "./Segmentos.css";

/**
 * Só o desenho: quem usa diz o valor ao leitor de tela e define o tamanho pela letra.
 * A DSEG7 não tem vírgula (o navegador cairia em outra fonte e o número
 * desalinharia), mas o ponto tem largura zero: o valor é desenhado com ponto
 * sobre o fantasma "8.888".
 */
function fantasmaNumerico(valor: string, casas: number): string {
  const indice = valor.indexOf(",");
  const decimais = indice === -1 ? 0 : valor.slice(indice + 1).replace(/\D/g, "").length;
  const digitos = "8".repeat(casas);
  if (decimais === 0 || decimais >= casas) return digitos;
  return `${digitos.slice(0, casas - decimais)}.${digitos.slice(casas - decimais)}`;
}

export function Segmentos({
  valor,
  casas,
  tipo = "numero",
}: {
  valor: string;
  casas: number;
  tipo?: "numero" | "codigo";
}) {
  // Na DSEG14, o til acende todos os segmentos.
  const fantasma = tipo === "codigo" ? "~".repeat(casas) : fantasmaNumerico(valor, casas);
  return (
    <span className={`segmentos segmentos-${tipo}`} aria-hidden="true">
      <span className="segmentos-fantasma" data-segmentos={fantasma} />
      <span className="segmentos-valor">{tipo === "codigo" ? valor : valor.replace(",", ".")}</span>
    </span>
  );
}

/** Desenho e leitura juntos: a tela mostra o ponto da DSEG7, e o leitor ouve a vírgula. */
export function ValorSegmentos({ valor }: { valor: string }) {
  return (
    <>
      <Segmentos valor={valor} casas={valor.replace(/\D/g, "").length} />
      <span className="sr-only">{valor}</span>
    </>
  );
}
