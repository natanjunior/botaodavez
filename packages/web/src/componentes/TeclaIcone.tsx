import { Icone, type NomeIcone } from "./Icone";
import { type AlturaTecla, type PropsTecla, Tecla } from "./Tecla";

const TAMANHO: Record<AlturaTecla, number> = { p: 20, m: 24, g: 28 };

/** Tecla quadrada só com ícone: o rótulo é o nome dela para o leitor de tela. */
export function TeclaIcone({
  icone,
  rotulo,
  altura = "m",
  className = "",
  ...resto
}: Omit<PropsTecla, "children" | "aria-label"> & { icone: NomeIcone; rotulo: string }) {
  return (
    <Tecla
      {...resto}
      altura={altura}
      className={`tecla-quadrada ${className}`.trim()}
      aria-label={rotulo}
    >
      <Icone nome={icone} tamanho={TAMANHO[altura]} />
    </Tecla>
  );
}
