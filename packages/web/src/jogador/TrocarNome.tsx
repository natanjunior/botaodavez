import { LIMITE_BRUTO_NOME, normalizarNome } from "@bdv/domain";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { EscolhaAvatar } from "../componentes/avatar/EscolhaAvatar.tsx";
import type { DadosAvatar } from "../componentes/avatar/estilos.ts";
import { Bloco } from "../componentes/Bloco.tsx";
import { CampoTexto } from "../componentes/CampoTexto.tsx";
import { focar } from "../componentes/foco.ts";
import { Tecla } from "../componentes/Tecla.tsx";
import { ESPERA_DA_RESPOSTA_MS } from "../conexao/semConexao.ts";
import type { Jogo } from "../conexao/useJogo.ts";
import { SEMENTES_SUGERIDAS, sortearSemente } from "./avatarInicial.ts";
import { motivoDoNome } from "./formato.ts";
import {
  CAMPO_NOME,
  CANCELAR,
  NOME_INVALIDO,
  nomeEmUso,
  SALVAR,
  TROCAR_DEPOIS,
  TROCAR_NOME,
  VOLTAR,
} from "./textos.ts";
import { useRecusaDoComando } from "./useRecusaDoComando.ts";

export type PedidoRenomear = { nome: string; avatar: DadosAvatar };

export function mesmoAvatar(a: DadosAvatar, b: DadosAvatar): boolean {
  return a.estilo === b.estilo && a.semente === b.semente;
}

/**
 * O bloco TROCAR NOME no lugar do módulo do meio (CEN-64, spec §6.3). SALVAR manda `renomear`,
 * avisa a `TelaJogo` do pedido e fica carregando até a resposta; quem fecha o bloco é ela, quando o retrato traz o nome e o avatar
 * novos. As recusas aparecem aqui, só as que chegaram depois do envio (§6.2).
 */
export function TrocarNome({
  atual,
  jogo,
  aoPedir,
  aoFechar,
  dentroDoPainel = false,
}: {
  atual: { nome: string; avatar: DadosAvatar };
  jogo: Pick<Jogo, "enviar" | "ultimaRecusa" | "ultimoErro">;
  aoPedir(pedido: PedidoRenomear): void;
  aoFechar(): void;
  /** No painel do avatar (spec R1 §7.4): VOLTAR para o menu no lugar de CANCELAR. */
  dentroDoPainel?: boolean;
}) {
  const [nome, setNome] = useState(atual.nome);
  const [avatar, setAvatar] = useState<DadosAvatar>(atual.avatar);
  const [nomeEnviado, setNomeEnviado] = useState("");
  /** O `renomear` que saiu e ainda não teve retrato, recusa nem o fim do prazo. */
  const [pedido, setPedido] = useState<PedidoRenomear | null>(null);
  const { marcarEnvio, limpar, recusa } = useRecusaDoComando(jogo.ultimaRecusa, jogo.ultimoErro);
  const campo = useRef<HTMLDivElement>(null);

  // A tecla TROCAR NOME some com o bloco aberto: o foco vai para o campo, sem rolar a página.
  useEffect(() => {
    focar(campo.current?.querySelector("input"));
  }, []);

  // A conexão pode cair sem resposta: a tecla não pode ficar esperando para sempre.
  useEffect(() => {
    if (pedido === null) return;
    const espera = setTimeout(() => setPedido(null), ESPERA_DA_RESPOSTA_MS);
    return () => clearTimeout(espera);
  }, [pedido]);

  useEffect(() => {
    if (recusa === null) return;
    setPedido(null);
    switch (recusa.codigo) {
      case "nomeEmUso":
      case "nomeInvalido":
      case "rodadaEmAndamento":
        return;
      default:
        console.warn("recusa no trocar nome:", recusa.codigo);
    }
  }, [recusa]);

  function salvar(evento: FormEvent) {
    evento.preventDefault();
    const limpo = normalizarNome(nome, LIMITE_BRUTO_NOME);
    if (limpo === null || motivoDoNome(nome) !== null) return;
    // nada a mudar: o retrato talvez nem viesse
    if (limpo === atual.nome && mesmoAvatar(avatar, atual.avatar)) {
      aoFechar();
      return;
    }
    marcarEnvio();
    setNomeEnviado(limpo);
    const saiu = jogo.enviar({ tipo: "renomear", nome: limpo, avatar });
    setPedido(saiu ? { nome: limpo, avatar } : null);
    aoPedir({ nome: limpo, avatar });
  }

  const erroDoNome =
    recusa?.codigo === "nomeEmUso"
      ? nomeEmUso(nomeEnviado)
      : recusa?.codigo === "nomeInvalido"
        ? NOME_INVALIDO
        : undefined;
  const motivo =
    motivoDoNome(nome) ?? (recusa?.codigo === "rodadaEmAndamento" ? TROCAR_DEPOIS : undefined);

  // o retrato com o nome novo costuma fechar o bloco; se não fechar, a espera acaba aqui
  const carregando =
    pedido !== null &&
    recusa === null &&
    !(atual.nome === pedido.nome && mesmoAvatar(atual.avatar, pedido.avatar));

  return (
    <Bloco titulo={TROCAR_NOME}>
      <form className="jogador-formulario" onSubmit={salvar}>
        <div ref={campo}>
          <CampoTexto
            rotulo={CAMPO_NOME}
            value={nome}
            maxLength={LIMITE_BRUTO_NOME}
            autoComplete="nickname"
            enterKeyHint="done"
            erro={erroDoNome}
            onChange={(evento) => {
              setNome(evento.target.value);
              limpar();
            }}
          />
        </div>
        <EscolhaAvatar
          valor={avatar}
          sementes={SEMENTES_SUGERIDAS}
          sortear={sortearSemente}
          onMudar={setAvatar}
        />
        <div className="jogador-teclas">
          <Tecla cor="cinzaClara" onClick={aoFechar}>
            {dentroDoPainel ? VOLTAR : CANCELAR}
          </Tecla>
          <Tecla type="submit" cor="laranja" motivo={motivo} carregando={carregando}>
            {SALVAR}
          </Tecla>
        </div>
      </form>
    </Bloco>
  );
}
