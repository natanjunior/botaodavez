import { type ReactNode, useEffect, useState } from "react";
import { useAbaOcupada } from "../aparelho/abas.ts";
import { useVersaoNova } from "../aparelho/versao.ts";
import { DisplayCodigo } from "../componentes/Display.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import {
  ATUALIZAR,
  ATUALIZE_O_APP,
  ATUALIZE_O_APP_TEXTO,
  LIMITE_REDE,
  TENTANDO_EM_INSTANTES,
  TENTAR_AGORA,
  TITULO_SEM_CONEXAO,
} from "../jogador/textos.ts";
import type { MotivoSemConexao } from "./semConexao.ts";
import "../jogador/jogador.css";

/**
 * A tela "sem conexão" (T11, spec E6 §6.6, D-87): um rack de um módulo com SEM CONEXÃO, o texto do
 * aparelho (ou o do limite de tentativas da rede), o código do jogo e a TENTAR AGORA preta. No
 * limite, a tecla fica travada até a espera do 4429 acabar; `extra` vai ao lado dela (o SAIR da
 * mesa).
 */
export function TelaSemConexao({
  texto,
  motivo,
  codigo,
  tentarAgora,
  tentando,
  limiteAte,
  extra,
}: {
  texto: string;
  motivo: MotivoSemConexao;
  codigo?: string;
  tentarAgora(): void;
  tentando: boolean;
  limiteAte: number | null;
  extra?: ReactNode;
}) {
  const [, redesenhar] = useState(0);
  const esperandoLimite = motivo === "limite" && limiteAte !== null && limiteAte > Date.now();
  // o fim da espera não muda nada na conexão: este relógio destrava a tecla
  useEffect(() => {
    if (!esperandoLimite || limiteAte === null) return;
    const relogio = setTimeout(() => redesenhar((n) => n + 1), limiteAte - Date.now());
    return () => clearTimeout(relogio);
  }, [esperandoLimite, limiteAte]);

  return (
    <section className="sem-conexao" aria-label={TITULO_SEM_CONEXAO}>
      <DisplayMensagem
        tom="aviso"
        titulo={TITULO_SEM_CONEXAO}
        apoio={motivo === "limite" ? LIMITE_REDE : texto}
      />
      {codigo !== undefined && <DisplayCodigo codigo={codigo} />}
      <div className="sem-conexao-teclas">
        {/* o motivo fica embaixo desta tecla, sem empurrar a do lado */}
        <div>
          <Tecla
            carregando={tentando}
            motivo={esperandoLimite ? TENTANDO_EM_INSTANTES : undefined}
            onClick={tentarAgora}
          >
            {TENTAR_AGORA}
          </Tecla>
        </div>
        {extra}
      </div>
    </section>
  );
}

/**
 * Sem retrato e com um retrato de tipo que este app não conhece (spec E6 §6.5): a internet
 * funciona, então não é a T11. A ATUALIZAR só com a versão nova esperando e nenhuma outra aba do
 * app numa rodada (D-92); sem ela, só o texto, e a tela troca sozinha quando a versão chegar.
 */
export function TelaAtualizeOApp({ codigo }: { codigo?: string }) {
  // sem retrato, esta aba não está em rodada nenhuma
  const outraOcupada = useAbaOcupada(false);
  const { disponivel, atualizar } = useVersaoNova();
  return (
    <section className="sem-conexao" aria-label={ATUALIZE_O_APP}>
      <DisplayMensagem tom="aviso" titulo={ATUALIZE_O_APP} apoio={ATUALIZE_O_APP_TEXTO} />
      {codigo !== undefined && <DisplayCodigo codigo={codigo} />}
      {disponivel && !outraOcupada && (
        <div className="sem-conexao-teclas">
          <Tecla onClick={atualizar}>{ATUALIZAR}</Tecla>
        </div>
      )}
    </section>
  );
}
