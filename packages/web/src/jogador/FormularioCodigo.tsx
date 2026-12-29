import { normalizarCodigo } from "@bdv/domain";
import { type FormEvent, useState } from "react";
import { useOnline } from "../aparelho/useOnline.ts";
import { Aviso } from "../componentes/Aviso.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { CampoCodigo } from "../componentes/CampoCodigo.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { CAMPO_CODIGO, CODIGO_DO_JOGO, ENTRAR, SEM_INTERNET } from "./textos.ts";
import "./jogador.css";
import "./entrada.css";

/**
 * O card CÓDIGO DO JOGO: o campo e a tecla ENTRAR, os dois na primeira tela (CEN-08, D-102). O erro
 * vale para o código `inicial`.
 */
export function FormularioCodigo({
  inicial = "",
  erro,
  aoEntrar,
}: {
  inicial?: string;
  erro?: string;
  aoEntrar(codigo: string): void;
}) {
  const [digitado, setDigitado] = useState(inicial);
  const codigo = normalizarCodigo(digitado);
  const online = useOnline();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (online && codigo !== null) aoEntrar(codigo);
  }

  return (
    <Bloco titulo={CODIGO_DO_JOGO}>
      <form className="jogador-formulario" onSubmit={enviar}>
        <CampoCodigo
          rotulo={CAMPO_CODIGO}
          valor={digitado}
          onMudar={setDigitado}
          erro={digitado === inicial ? erro : undefined}
        />
        <Tecla
          type="submit"
          cor="laranja"
          altura="g"
          aria-disabled={codigo === null}
          motivo={online ? undefined : SEM_INTERNET}
        >
          {ENTRAR}
        </Tecla>
        {!online && <Aviso tipo="alerta" texto={SEM_INTERNET} />}
      </form>
    </Bloco>
  );
}
