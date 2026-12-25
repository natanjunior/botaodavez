import type { DadosAvatar } from "@bdv/domain";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { AGUARDANDO } from "./textos.ts";

/** O pedido foi mandado e o organizador ainda não respondeu (CEN-06). */
export function ModuloAguardando({ nome, avatar }: { nome: string; avatar: DadosAvatar }) {
  return <DisplayMensagem tom="aguardando" titulo={AGUARDANDO} apoio={nome} avatar={avatar} />;
}
