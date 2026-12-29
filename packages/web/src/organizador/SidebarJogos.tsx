import { Sidebar, SidebarContent, SidebarHeader } from "../componentes/ui/sidebar.tsx";
import { NOME_PRODUTO } from "../jogador/textos.ts";
import { MEUS_JOGOS } from "./textos.ts";
import "./sidebar-jogos.css";

/** MEUS JOGOS na sidebar da mesa (R1 §7.5): o nome do produto e a lista de jogos. */
export function SidebarJogos(_p: { codigoAtual: string | null }) {
  return (
    <Sidebar>
      <SidebarHeader className="sidebar-jogos-topo">
        <p className="sidebar-jogos-produto">{NOME_PRODUTO}</p>
      </SidebarHeader>
      <SidebarContent className="sidebar-jogos-conteudo">
        <h2 className="sidebar-jogos-titulo">{MEUS_JOGOS}</h2>
      </SidebarContent>
    </Sidebar>
  );
}
