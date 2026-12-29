import "./Segmentos.css";

/**
 * Só o desenho: quem usa diz o valor ao leitor de tela e define o tamanho pela letra.
 * A DSEG7 não tem vírgula (o navegador cairia em outra fonte e o número
 * desalinharia), mas o ponto tem largura zero: o valor é desenhado com ponto
 * sobre o fantasma "8.888", e a casa do ponto (`data-virgula`) ganha a cauda
 * desenhada no CSS, que faz do ponto uma vírgula.
 */
function fantasmaNumerico(valor: string, casas: number): string {
  const indice = valor.indexOf(",");
  const decimais = indice === -1 ? 0 : valor.slice(indice + 1).replace(/\D/g, "").length;
  const digitos = "8".repeat(casas);
  if (decimais === 0 || decimais >= casas) return digitos;
  return `${digitos.slice(0, casas - decimais)}.${digitos.slice(casas - decimais)}`;
}

/** Corta logo depois do primeiro separador, que fica na primeira parte. */
function partir(texto: string, separador: string): [string, string] | null {
  const indice = texto.indexOf(separador);
  if (indice === -1) return null;
  return [texto.slice(0, indice + 1), texto.slice(indice + 1)];
}

/**
 * O valor à vista: o ponto da fonte no lugar da vírgula e, logo depois dele, a casa
 * da vírgula (`data-virgula`), vazia e sem largura, onde o CSS desenha a cauda. O ponto
 * continua no mesmo nó de texto que os dígitos de antes: "0.312" se lê inteiro.
 */
function ValorNumerico({ valor }: { valor: string }) {
  const partes = partir(valor, ",");
  if (partes === null) return <span className="segmentos-valor">{valor}</span>;
  return (
    <span className="segmentos-valor">
      {partes[0].replace(",", ".")}
      <span className="segmentos-virgula" data-virgula="" />
      {partes[1]}
    </span>
  );
}

/** O fantasma fica fora do HTML: cada pedaço desenha o seu atributo, e a casa da vírgula leva a cauda apagada. */
function FantasmaNumerico({ fantasma }: { fantasma: string }) {
  const partes = partir(fantasma, ".");
  return (
    <span className="segmentos-fantasma" data-segmentos={fantasma}>
      {partes === null ? (
        <span data-segmentos={fantasma} />
      ) : (
        <>
          <span data-segmentos={partes[0]} />
          <span className="segmentos-virgula" data-virgula="" />
          <span data-segmentos={partes[1]} />
        </>
      )}
    </span>
  );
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
  return (
    <span className={`segmentos segmentos-${tipo}`} aria-hidden="true">
      {tipo === "codigo" ? (
        <>
          {/* Na DSEG14, o til acende todos os segmentos. */}
          <span className="segmentos-fantasma" data-segmentos={"~".repeat(casas)}>
            <span data-segmentos={"~".repeat(casas)} />
          </span>
          <span className="segmentos-valor">{valor}</span>
        </>
      ) : (
        <>
          <FantasmaNumerico fantasma={fantasmaNumerico(valor, casas)} />
          <ValorNumerico valor={valor} />
        </>
      )}
    </span>
  );
}

/** Desenho e leitura juntos: a tela mostra o ponto com cauda, e o leitor ouve a vírgula. */
export function ValorSegmentos({ valor }: { valor: string }) {
  return (
    <>
      <Segmentos valor={valor} casas={valor.replace(/\D/g, "").length} />
      <span className="sr-only">{valor}</span>
    </>
  );
}
