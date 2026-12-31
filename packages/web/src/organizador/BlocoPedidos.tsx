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
import "./bloco-jogadores.css";
import "./lista.css";

/**
 * Quem pediu agora: os ids que não estavam no retrato anterior. O primeiro retrato (abrir ou
 * recarregar a mesa) não anuncia nada, só aprende quem já estava pedindo. O texto fica até o
 * próximo pedido novo; `vez` conta os anúncios, para o mesmo nome pedindo de novo ser relido.
 */
function useAnuncioDePedidos(pedidos: readonly PedidoVisivel[]) {
  const anteriores = useRef<ReadonlySet<string> | null>(null);
  const [anuncio, setAnuncio] = useState({ texto: "", vez: 0 });
  useEffect(() => {
    const antes = anteriores.current;
    anteriores.current = new Set(pedidos.map((p) => p.participacaoId));
    if (antes === null) return;
    const novos = pedidos.filter((p) => !antes.has(p.participacaoId)).map((p) => p.nome);
    if (novos.length === 0) return;
    const texto = pediuParaEntrar(novos);
    setAnuncio(({ vez }) => ({ texto, vez: vez + 1 }));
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
  aoAceitar,
}: {
  pedidos: readonly PedidoVisivel[];
  comandar(m: MensagemCliente): boolean;
  semConexao: string | null;
  /** O ACEITAR saiu: quem chama leva o foco à linha nova em JOGADORES. */
  aoAceitar(participacaoId: string): void;
}) {
  const anuncio = useAnuncioDePedidos(pedidos);
  const motivo = semConexao ?? undefined;
  return (
    <>
      <p className="sr-only" role="status">
        {/* O `key` troca o nó de dentro: a região fica, e o leitor de tela lê o que entrou nela
            (uma região remontada já com o texto não seria lida). */}
        <span key={anuncio.vez}>{anuncio.texto}</span>
      </p>
      {pedidos.length > 0 && (
        <Bloco titulo={pedidosParaEntrar(pedidos.length)}>
          <ListaAcoes rotulo={PEDIDOS_PARA_ENTRAR} colunas={COLUNAS_PEDIDOS}>
            {pedidos.map(({ participacaoId, nome, avatar }) => (
              <LinhaAcao
                key={participacaoId}
                // sem o sinal "Aguardando" em cada linha: o título já diz que são pedidos (DO-22)
                item={{ id: participacaoId, nome, avatar }}
                acoes={
                  <>
                    <Tecla
                      aria-label={comNome(ACEITAR, nome)}
                      motivo={motivo}
                      onClick={() => {
                        if (comandar({ tipo: "aceitar", participacaoId }))
                          aoAceitar(participacaoId);
                      }}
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
