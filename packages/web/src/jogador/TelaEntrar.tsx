import { LIMITE_BRUTO_NOME, normalizarNome } from "@bdv/domain";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { guardarPerfil, lerPerfil } from "../aparelho/perfil.ts";
import { useOnline } from "../aparelho/useOnline.ts";
import { Aviso } from "../componentes/Aviso.tsx";
import { EscolhaAvatar } from "../componentes/avatar/EscolhaAvatar.tsx";
import type { DadosAvatar } from "../componentes/avatar/estilos.ts";
import { Bloco } from "../componentes/Bloco.tsx";
import { CampoTexto } from "../componentes/CampoTexto.tsx";
import { Confirmacao } from "../componentes/Confirmacao.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { ESPERA_DA_RESPOSTA_MS } from "../conexao/semConexao.ts";
import type { Jogo } from "../conexao/useJogo.ts";
import { ESTILO_AVATAR, SEMENTES_SUGERIDAS, sortearSemente } from "./avatarInicial.ts";
import { BarraTopo } from "./BarraTopo.tsx";
import { motivoDoNome } from "./formato.ts";
import {
  CAMPO_NOME,
  ENTRAR,
  ENTRAR_COMO_OUTRA,
  entrarNoJogoCodigo,
  LIMITE_ENTRADA,
  NOME_INVALIDO,
  nomeEmUso,
  OUTRA_PESSOA,
  RECUSADO,
  REMOVIDO,
  SEM_INTERNET,
} from "./textos.ts";
import { useRecusaDoComando } from "./useRecusaDoComando.ts";
import "./jogador.css";
import "./entrada.css";

export function TelaEntrar({
  cabecalho,
  motivo,
  jogo,
  aoTrocarPessoa,
  aoJogoEncerrado,
  avisos,
}: {
  cabecalho: { codigo: string; nomeJogo: string };
  motivo: "novo" | "recusado" | "saiu" | "removido";
  jogo: Pick<Jogo, "enviar" | "ultimaRecusa" | "ultimoErro">;
  aoTrocarPessoa(): void;
  aoJogoEncerrado(): void;
  /** O "Reconectando…" e o aviso de versão (D-85) da `TelaJogo`: no alto, logo abaixo da barra. */
  avisos?: ReactNode;
}) {
  const [perfil] = useState(() => lerPerfil());
  const [nome, setNome] = useState(perfil?.nome ?? "");
  const [avatar, setAvatar] = useState<DadosAvatar>(
    () => perfil?.avatar ?? { estilo: ESTILO_AVATAR, semente: sortearSemente() },
  );
  const [nomeEnviado, setNomeEnviado] = useState("");
  const [esperando, setEsperando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const { marcarEnvio, limpar, recusa, erro } = useRecusaDoComando(
    jogo.ultimaRecusa,
    jogo.ultimoErro,
  );

  const online = useOnline();

  const encerrado = useRef(aoJogoEncerrado);
  encerrado.current = aoJogoEncerrado;

  useEffect(() => {
    if (recusa === null) return;
    switch (recusa.codigo) {
      case "nomeEmUso":
      case "nomeInvalido":
      // Toque duplo ou corrida: o próximo retrato mostra o estado certo.
      case "jaPendente":
      case "jaAtivo":
        return;
      case "jogoEncerrado":
        encerrado.current();
        return;
      default:
        console.warn("recusa na entrada:", recusa.codigo);
    }
  }, [recusa]);

  useEffect(() => {
    if (erro !== null && erro.erro !== "limite") console.warn("erro na entrada:", erro.erro);
  }, [erro]);

  // A conexão pode cair sem resposta: a tecla não pode ficar esperando para sempre.
  useEffect(() => {
    if (!esperando) return;
    const espera = setTimeout(() => setEsperando(false), ESPERA_DA_RESPOSTA_MS);
    return () => clearTimeout(espera);
  }, [esperando]);

  function editar() {
    limpar();
    setEsperando(false);
  }

  function entrar(evento: FormEvent) {
    evento.preventDefault();
    const limpo = normalizarNome(nome, LIMITE_BRUTO_NOME);
    if (!online || limpo === null || motivoDoNome(nome) !== null) return;
    marcarEnvio();
    setNomeEnviado(limpo);
    setEsperando(jogo.enviar({ tipo: "pedirEntrada", nome: limpo, avatar }));
    guardarPerfil({ nome: limpo, avatar });
  }

  const erroDoNome =
    recusa?.codigo === "nomeEmUso"
      ? nomeEmUso(nomeEnviado)
      : recusa?.codigo === "nomeInvalido"
        ? NOME_INVALIDO
        : undefined;

  // Um card só (spec R2 §5.9): o nome, a grade de avatares e ENTRAR.
  return (
    <main className="jogador entrada">
      <BarraTopo eu={null} />
      {avisos}
      {motivo === "recusado" && <Aviso tipo="alerta" texto={RECUSADO} />}
      {motivo === "removido" && <Aviso tipo="info" texto={REMOVIDO} />}
      <Bloco titulo={entrarNoJogoCodigo(cabecalho.codigo)}>
        <form className="jogador-formulario" onSubmit={entrar}>
          <CampoTexto
            rotulo={CAMPO_NOME}
            value={nome}
            maxLength={LIMITE_BRUTO_NOME}
            autoComplete="nickname"
            enterKeyHint="go"
            erro={erroDoNome}
            onChange={(evento) => {
              setNome(evento.target.value);
              editar();
            }}
          />
          <EscolhaAvatar
            valor={avatar}
            sementes={SEMENTES_SUGERIDAS}
            sortear={sortearSemente}
            onMudar={(novo) => {
              setAvatar(novo);
              editar();
            }}
          />
          <Tecla
            type="submit"
            cor="laranja"
            altura="g"
            motivo={online ? (motivoDoNome(nome) ?? undefined) : SEM_INTERNET}
            carregando={esperando && recusa === null && erro === null}
          >
            {ENTRAR}
          </Tecla>
          {!online && <Aviso tipo="alerta" texto={SEM_INTERNET} />}
          {erro?.erro === "limite" && <Aviso tipo="alerta" texto={LIMITE_ENTRADA} />}
        </form>
      </Bloco>
      {perfil && (
        <>
          <Tecla cor="cinzaClara" onClick={() => setConfirmando(true)}>
            {ENTRAR_COMO_OUTRA}
          </Tecla>
          <Confirmacao
            aberta={confirmando}
            onFechar={() => setConfirmando(false)}
            titulo={OUTRA_PESSOA.titulo}
            consequencia={OUTRA_PESSOA.consequencia}
            textoConfirmar={OUTRA_PESSOA.confirmar}
            onConfirmar={aoTrocarPessoa}
          />
        </>
      )}
    </main>
  );
}
