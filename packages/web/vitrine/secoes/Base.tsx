import LayoutGrid from "lucide-react/icons/layout-grid";
import { type CSSProperties, useId } from "react";
import { Bloco } from "@/componentes/Bloco";
import { classesTecla, TampaTecla, Tecla } from "@/componentes/Tecla";
import { Input } from "@/componentes/ui/input";
import { Separator } from "@/componentes/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/componentes/ui/sheet";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarProvider,
} from "@/componentes/ui/sidebar";
import { Skeleton } from "@/componentes/ui/skeleton";
import "../../src/organizador/sidebar-jogos.css";

const CORPOS = [
  { corpo: "bege", nome: "Bege" },
  { corpo: "chumbo", nome: "Chumbo" },
] as const;

const LADOS = [
  { lado: "right", rotulo: "ABRIR PELA DIREITA" },
  { lado: "left", rotulo: "ABRIR PELA ESQUERDA" },
] as const;

function DemoSheet() {
  return (
    <div className="vt-fileira">
      {LADOS.map(({ lado, rotulo }) => (
        <Sheet key={lado}>
          <SheetTrigger asChild>
            <Tecla altura="p" cor="cinzaClara">
              {rotulo}
            </Tecla>
          </SheetTrigger>
          <SheetContent side={lado}>
            <SheetHeader>
              <SheetTitle>Painel lateral</SheetTitle>
              <SheetDescription>
                Entra pelo lado e some inteiro ao fechar: no ✕, no Esc ou no véu.
              </SheetDescription>
            </SheetHeader>
            <div className="p-4">
              <SheetClose asChild>
                <Tecla altura="p">VOLTAR</Tecla>
              </SheetClose>
            </div>
          </SheetContent>
        </Sheet>
      ))}
    </div>
  );
}

function DemoSidebar() {
  return (
    <div className="h-72 w-full max-w-md overflow-hidden rounded-lg border border-border">
      <SidebarProvider
        className="min-h-0 h-full"
        style={{ "--sidebar-width": "min(16rem, 100%)" } as CSSProperties}
      >
        <Sidebar collapsible="none">
          <SidebarHeader className="sidebar-jogos-topo">
            <p className="sidebar-jogos-produto">Botão da Vez</p>
          </SidebarHeader>
          <SidebarContent className="sidebar-jogos-conteudo">
            <button
              type="button"
              aria-pressed="true"
              className={classesTecla({
                cor: "cinzaClara",
                altura: "p",
                pressionada: true,
                className: "sidebar-jogos-tecla",
              })}
            >
              <TampaTecla>
                <LayoutGrid size="1.125rem" aria-hidden="true" />
                JOGOS
              </TampaTecla>
            </button>
          </SidebarContent>
          <SidebarFooter className="sidebar-jogos-pe">
            <p className="sidebar-jogos-email">organizador@exemplo.com</p>
            <Tecla altura="p" cor="cinzaClara" className="sidebar-jogos-tecla">
              SAIR
            </Tecla>
          </SidebarFooter>
        </Sidebar>
      </SidebarProvider>
    </div>
  );
}

function Demonstracoes() {
  const idCampo = useId();
  return (
    <div className="vt-pilha">
      <DemoSheet />
      <Separator />
      <div className="vt-pilha">
        <Skeleton className="h-4 w-48 max-w-full" />
        <Skeleton className="h-4 w-32 max-w-full" />
      </div>
      <div>
        <label htmlFor={idCampo}>Nome do jogo</label>
        <Input id={idCampo} defaultValue="Natal da família" />
      </div>
      <DemoSidebar />
    </div>
  );
}

/** Os componentes de base do shadcn/ui com os nossos tokens, nos dois corpos. */
export function Base() {
  return (
    <div className="vt-corpos">
      {CORPOS.map(({ corpo, nome }) => (
        <div key={corpo} className="vt-corpo" data-corpo={corpo}>
          <Bloco titulo={nome}>
            <Demonstracoes />
          </Bloco>
        </div>
      ))}
    </div>
  );
}
