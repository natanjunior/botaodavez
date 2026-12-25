import type { Retrato } from "@bdv/domain";
import { Bloco } from "../componentes/Bloco.tsx";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { emSegundos } from "./formato.ts";
import { SALA, SEM_VENCEDOR_AINDA, ULTIMO_VENCEDOR } from "./textos.ts";

/** A sala de espera: o último vencedor, com avatar e tempo (CEN-51 é do telão; aqui dá assunto). */
export function ModuloSala({ retrato }: { retrato: Extract<Retrato, { tipo: "jogo" }> }) {
  return (
    <Bloco titulo={SALA}>
      <DisplayLista
        rotulo={ULTIMO_VENCEDOR}
        itens={retrato.ultimosVencedores.map((v) => ({
          id: v.participacaoId,
          nome: v.nome,
          avatar: v.avatar,
          valor: emSegundos(v.ms),
          destaque: v.participacaoId === retrato.eu,
        }))}
        vazio={SEM_VENCEDOR_AINDA}
      />
    </Bloco>
  );
}
