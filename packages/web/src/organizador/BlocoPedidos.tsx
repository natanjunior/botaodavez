import type { MensagemCliente, PedidoVisivel } from "@bdv/domain";
import { useEffect, useRef, useState } from "react";
import { Bloco } from "../componentes/Bloco.tsx";
import { LinhaAcao, ListaAcoes } from "../componentes/LinhaAcao.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import {
  ACEITAR,
  COLUNAS_PEDIDOS,
  comNome,
  PEDIDOS_PARA_ENTRAR,
  pedidosParaEntrar,
  pediuParaEntrar,
  RECUSAR,
} from "./textos.ts";

/**
 * Quem pediu agora: os ids que não estavam no retrato anterior. O primeiro retrato (abrir ou
 * recarregar a mesa) não anuncia nada, só aprende quem já estava pedindo.
 */
function useAnuncioDePedidos(pedidos: readonly PedidoVisivel[]): string {
  const anteriores = useRef<ReadonlySet<string> | null>(null);
  const [anuncio, setAnuncio] = useState("");
  useEffect(() => {
    const antes = anteriores.current;
    anteriores.current = new Set(pedidos.map((p) => p.participacaoId));
    if (antes === null) return;
    const novos = pedidos.filter((p) => !antes.has(p.participacaoId)).map((p) => p.nome);
    // Vazio quando não há novo: assim o mesmo nome pedindo de novo muda o texto e é anunciado.
    setAnuncio(novos.length > 0 ? pediuParaEntrar(novos) : "");
  }, [pedidos]);
  return anuncio;
}

/**
 * PEDIDOS PARA ENTRAR (CEN-06, 15, 17, 61, 62): só com pedidos, acima de JOGADORES. ACEITAR e
 * RECUSAR sem confirmação (recusar não apaga nada). A região viva fica sempre montada, também sem
 * pedidos: uma que nasce junto com o texto não é lida, e o organizador pode estar olhando a TV.
 */
export function BlocoPedidos({
  pedidos,
  comandar,
  semConexao,
}: {
  pedidos: readonly PedidoVisivel[];
  comandar(m: MensagemCliente): boolean;
  semConexao: string | null;
}) {
  const anuncio = useAnuncioDePedidos(pedidos);
  const motivo = semConexao ?? undefined;
  return (
    <>
      <p className="sr-only" role="status">
        {anuncio}
      </p>
      {pedidos.length > 0 && (
        <Bloco titulo={pedidosParaEntrar(pedidos.length)}>
          <ListaAcoes rotulo={PEDIDOS_PARA_ENTRAR} colunas={COLUNAS_PEDIDOS}>
            {pedidos.map(({ participacaoId, nome, avatar }) => (
              <LinhaAcao
                key={participacaoId}
                item={{ id: participacaoId, nome, avatar, sinal: "aguardando" }}
                acoes={
                  <>
                    <Tecla
                      aria-label={comNome(ACEITAR, nome)}
                      motivo={motivo}
                      onClick={() => comandar({ tipo: "aceitar", participacaoId })}
                    >
                      {ACEITAR}
                    </Tecla>
                    <Tecla
                      cor="cinzaClara"
                      aria-label={comNome(RECUSAR, nome)}
                      motivo={motivo}
                      onClick={() => comandar({ tipo: "recusar", participacaoId })}
                    >
                      {RECUSAR}
                    </Tecla>
                  </>
                }
              />
            ))}
          </ListaAcoes>
        </Bloco>
      )}
    </>
  );
}
