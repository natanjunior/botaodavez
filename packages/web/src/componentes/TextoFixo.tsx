import "./TextoFixo.css";

/** Reserva a largura da maior opção; as outras ficam invisíveis e fora do leitor de tela. */
export function TextoFixo({ opcoes, atual }: { opcoes: readonly string[]; atual: string }) {
  return (
    <span className="texto-fixo">
      {[...new Set([...opcoes, atual])].map((opcao) => (
        <span key={opcao} aria-hidden={opcao === atual ? undefined : true}>
          {opcao}
        </span>
      ))}
    </span>
  );
}
