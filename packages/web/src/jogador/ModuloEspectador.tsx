import type { Retrato } from "@bdv/domain";
import { Bloco } from "../componentes/Bloco.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { nomesDosEscalados } from "./formato.ts";
import { rodadaN } from "./textos.ts";

/** Rodada em andamento sem mim: quem joga (CEN-17). A lista de rivais vem da pilha da `TelaJogo`. */
export function ModuloEspectador({ retrato }: { retrato: Extract<Retrato, { tipo: "jogo" }> }) {
  return (
    <Bloco titulo={rodadaN(retrato.rodada?.numero ?? 0)}>
      <DisplayMensagem tom="aguardando" titulo={nomesDosEscalados(retrato)} />
    </Bloco>
  );
}
