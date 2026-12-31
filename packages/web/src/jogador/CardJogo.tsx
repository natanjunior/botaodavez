import { useId } from "react";
import { LuzTexto } from "../componentes/LuzTexto.tsx";
import { LUZ_RECONECTANDO, ONLINE } from "./textos.ts";
import "../componentes/Bloco.css";
import "./CardJogo.css";

const TEXTOS_LUZ = [ONLINE, LUZ_RECONECTANDO] as const;

/**
 * O card do jogo em uma linha de 44 px (spec R1 §7.4, D-99b): o nome do jogo, que corta com
 * reticências, e a luz da minha conexão. ONLINE e RECONECTANDO moram no mesmo lugar, encostados
 * na direita: o texto escondido não guarda largura, e a altura do card não muda.
 */
export function CardJogo({ nomeJogo, conectado }: { nomeJogo: string; conectado: boolean }) {
  const idNome = useId();
  return (
    <section className="bloco card-jogo" aria-labelledby={idNome}>
      <h2 id={idNome} className="card-jogo-nome">
        {nomeJogo}
      </h2>
      <LuzTexto ligada={conectado} textos={TEXTOS_LUZ} />
    </section>
  );
}
