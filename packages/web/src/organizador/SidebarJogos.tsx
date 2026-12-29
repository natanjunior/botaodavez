import { Link, useNavigate } from "@tanstack/react-router";
import { EllipsisIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useOnline } from "../aparelho/useOnline.ts";
import { Aviso } from "../componentes/Aviso.tsx";
import { Confirmacao } from "../componentes/Confirmacao.tsx";
import { focar } from "../componentes/foco.ts";
import { Tecla } from "../componentes/Tecla.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../componentes/ui/dropdown-menu.tsx";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "../componentes/ui/sidebar.tsx";
import { NOME_PRODUTO, SEM_CONEXAO_COMPUTADOR } from "../jogador/textos.ts";
import { type ApiJogos, criarApiJogos, type ErroApi, type JogoDaLista } from "./api.ts";
import { useJogoAberto } from "./jogoAberto.tsx";
import { sessaoDaPagina, useSessao } from "./sessaoDaPagina.ts";
import {
  APAGAR,
  CAMPO_NOME_OU_CODIGO,
  consequenciaDeApagar,
  estadoDoJogo,
  MEUS_JOGOS,
  maisOpcoesDe,
  NOME_MUDOU,
  NOVO_JOGO,
  perguntaApagar,
  SAIR,
  SAIR_DA_CONTA,
  SEM_JOGOS,
  TENTAR_DE_NOVO,
  textoDoErroApi,
} from "./textos.ts";
import "./sidebar-jogos.css";

/** Abertos primeiro, encerrados depois; dentro de cada grupo, a ordem do servidor. */
function emOrdem(jogos: readonly JogoDaLista[]): JogoDaLista[] {
  return [...jogos.filter((j) => !j.encerrado), ...jogos.filter((j) => j.encerrado)];
}

/**
 * MEUS JOGOS na sidebar da mesa (R1 §7.5; CEN-02, 04, 55): NOVO JOGO, a lista com o estado de cada
 * jogo e o ⋯ com APAGAR (D-76), e no pé o e-mail e SAIR confirmado (N11, D-78). A lista é lida ao
 * montar (uma vez: a rota de layout não remonta a sidebar ao trocar de jogo), depois de criar ou
 * apagar, e quando o nome ou o encerrado do jogo aberto mudam no retrato.
 */
export function SidebarJogos({ codigoAtual, api }: { codigoAtual: string | null; api?: ApiJogos }) {
  const apiJogos = useMemo(() => api ?? criarApiJogos({ sessao: sessaoDaPagina() }), [api]);
  const navegar = useNavigate();
  // na janela estreita a sidebar é um painel: escolher ou criar um jogo o fecha
  const { setOpenMobile } = useSidebar();
  const estado = useSessao();
  const online = useOnline();
  /** `null`: a lista ainda não chegou. */
  const [jogos, setJogos] = useState<JogoDaLista[] | null>(null);
  const [semLista, setSemLista] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [aApagar, setAApagar] = useState<JogoDaLista | null>(null);
  const [apagados, setApagados] = useState(0);
  const [sair, setSair] = useState(false);
  const lista = useRef<HTMLDivElement>(null);
  const ultimaLeitura = useRef(0);
  const carregada = useRef(false);
  const criandoAgora = useRef(false);

  // `semSessao` não tem aviso: a sessão já é `sem`, e o portão da página mostra o login.
  const avisar = useCallback((falha: ErroApi) => {
    if (falha === "semSessao") return;
    setErro(textoDoErroApi(falha === "confirmacao" ? "outro" : falha));
  }, []);

  const ler = useCallback(async () => {
    const leitura = ++ultimaLeitura.current;
    const resposta = await apiJogos.listar();
    // Só a leitura mais nova vale: uma antiga traria de volta a linha recém-apagada.
    if (leitura !== ultimaLeitura.current) return;
    if (resposta.ok) {
      if (!carregada.current) setErro(null);
      carregada.current = true;
      setJogos(resposta.valor);
      setSemLista(false);
      return;
    }
    if (resposta.erro === "semSessao") return;
    setSemLista(true);
    avisar(resposta.erro === "rede" && !carregada.current ? "rede" : resposta.erro);
  }, [apiJogos, avisar]);

  useEffect(() => {
    void ler();
  }, [ler]);

  // A rede voltou antes de a lista chegar: lê de novo.
  useEffect(() => {
    if (online && !carregada.current && semLista) void ler();
  }, [online, semLista, ler]);

  // O retrato do jogo aberto mudou o nome ou o encerrado: a linha dele fica velha.
  const aberto = useJogoAberto();
  const jogosAgora = useRef(jogos);
  jogosAgora.current = jogos;
  useEffect(() => {
    if (aberto === null) return;
    const linha = jogosAgora.current?.find((j) => j.codigo === aberto.codigo);
    if (linha === undefined) return;
    if (linha.nome !== aberto.nome || linha.encerrado !== aberto.encerrado) void ler();
  }, [aberto, ler]);

  // A linha apagada levou o foco embora: ele fica na lista. Quem já foi para outro lugar, fica lá.
  useLayoutEffect(() => {
    if (apagados === 0) return;
    const foco = document.activeElement;
    if (foco === null || foco === document.body) focar(lista.current);
  }, [apagados]);

  async function criar() {
    // Um clique duplo cria um jogo só: o segundo chega antes do re-render que trava a tecla.
    if (criandoAgora.current) return;
    criandoAgora.current = true;
    setErro(null);
    setCriando(true);
    const resposta = await apiJogos.criar();
    criandoAgora.current = false;
    setCriando(false);
    if (resposta.ok) {
      void ler();
      setOpenMobile(false);
      void navegar({ to: "/mesa/$codigo", params: { codigo: resposta.valor.codigo } });
      return;
    }
    avisar(resposta.erro);
  }

  /**
   * A regra da `Confirmacao` (`trim` e minúsculas) é mais estrita que o `confirmaApagar` do
   * domínio: o que ela aceita o servidor aceita (spec §6.3).
   */
  async function apagar({ codigo }: JogoDaLista, digitado: string) {
    setErro(null);
    const resposta = await apiJogos.apagar(codigo, digitado);
    if (resposta.ok) {
      setJogos((atual) => atual?.filter((jogo) => jogo.codigo !== codigo) ?? null);
      setApagados((n) => n + 1);
      if (codigo === codigoAtual) void navegar({ to: "/mesa" });
    } else if (resposta.erro === "confirmacao") {
      setErro(NOME_MUDOU);
    } else {
      avisar(resposta.erro);
      return;
    }
    void ler();
  }

  const ordenados = jogos === null ? null : emOrdem(jogos);

  return (
    <Sidebar>
      <SidebarHeader className="sidebar-jogos-topo">
        <p className="sidebar-jogos-produto">{NOME_PRODUTO}</p>
        <Tecla cor="laranja" carregando={criando} onClick={() => void criar()}>
          {NOVO_JOGO}
        </Tecla>
      </SidebarHeader>
      <SidebarContent className="sidebar-jogos-conteudo">
        <h2 className="sidebar-jogos-titulo">{MEUS_JOGOS}</h2>
        {erro !== null && <Aviso tipo="alerta" texto={erro} />}
        {jogos === null && semLista && (
          <div className="sidebar-jogos-sem-lista">
            {!online && <p className="sidebar-jogos-vazio">{SEM_CONEXAO_COMPUTADOR}</p>}
            <Tecla cor="cinzaClara" altura="p" onClick={() => void ler()}>
              {TENTAR_DE_NOVO}
            </Tecla>
          </div>
        )}
        {/* `role="group"`: um `<div>` sem papel não pode levar `aria-label`; `<fieldset>` é de formulário */}
        {/* biome-ignore lint/a11y/useSemanticElements: um grupo que só recebe o foco devolvido, sem campos */}
        <div
          role="group"
          tabIndex={-1}
          ref={lista}
          aria-label={MEUS_JOGOS}
          className="organizador-lista sidebar-jogos-lista"
        >
          {ordenados === null ? (
            !semLista && <p className="sidebar-jogos-vazio">Carregando…</p>
          ) : ordenados.length === 0 ? (
            <p className="sidebar-jogos-vazio">{SEM_JOGOS}</p>
          ) : (
            <SidebarMenu aria-label={MEUS_JOGOS}>
              {ordenados.map((jogo) => {
                const atual = jogo.codigo === codigoAtual;
                return (
                  <SidebarMenuItem
                    key={jogo.codigo}
                    className="sidebar-jogo"
                    data-encerrado={jogo.encerrado ? "" : undefined}
                  >
                    <SidebarMenuButton asChild isActive={atual} size="lg">
                      <Link
                        to="/mesa/$codigo"
                        params={{ codigo: jogo.codigo }}
                        aria-current={atual ? "page" : undefined}
                        className="sidebar-jogo-link"
                        onClick={() => setOpenMobile(false)}
                      >
                        <span className="sidebar-jogo-nome">{jogo.nome}</span>
                        <span className="sidebar-jogo-detalhe">
                          {jogo.codigo} · {estadoDoJogo(jogo)}
                        </span>
                      </Link>
                    </SidebarMenuButton>
                    {/* sem `modal`: o modal esconde o `#root` do leitor de tela com o foco ainda nele */}
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <SidebarMenuAction
                          className="sidebar-jogo-mais"
                          aria-label={maisOpcoesDe(jogo.nome)}
                        >
                          <EllipsisIcon aria-hidden="true" />
                        </SidebarMenuAction>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent side="right" align="start" className="sidebar-menu">
                        <DropdownMenuItem
                          className="sidebar-menu-item"
                          onSelect={() => setAApagar(jogo)}
                        >
                          {APAGAR}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          )}
        </div>
      </SidebarContent>
      <SidebarFooter className="sidebar-jogos-pe">
        {estado.tipo === "com" && <p className="sidebar-jogos-email">{estado.email}</p>}
        <Tecla cor="cinzaClara" altura="p" onClick={() => setSair(true)}>
          {SAIR}
        </Tecla>
      </SidebarFooter>
      {aApagar !== null && (
        <Confirmacao
          aberta
          onFechar={() => setAApagar(null)}
          titulo={perguntaApagar(aApagar.nome)}
          consequencia={consequenciaDeApagar(aApagar.rodadas)}
          digitar={{ rotulo: CAMPO_NOME_OU_CODIGO, aceitos: [aApagar.nome, aApagar.codigo] }}
          textoConfirmar={APAGAR}
          onConfirmar={(digitado) => void apagar(aApagar, digitado)}
        />
      )}
      {sair && (
        <Confirmacao
          aberta
          onFechar={() => setSair(false)}
          titulo={SAIR_DA_CONTA.titulo}
          consequencia={SAIR_DA_CONTA.consequencia}
          textoConfirmar={SAIR_DA_CONTA.confirmar}
          // Só a sessão deste aparelho (D-78); com ela fora, o portão mostra o login.
          onConfirmar={() =>
            void sessaoDaPagina()
              .sair()
              .catch(() => {})
          }
        />
      )}
    </Sidebar>
  );
}
