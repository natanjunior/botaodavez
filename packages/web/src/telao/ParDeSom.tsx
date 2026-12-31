import { useEffect, useRef } from "react";
import { tocadorDaPagina, useAudioLiberado } from "../aparelho/sons.ts";
import { AcaoEstado } from "../componentes/AcaoEstado.tsx";
import { ACOES_SOM, ESTADOS_SOM } from "../jogador/textos.ts";

/**
 * O par do som do telão desde o começo (spec R2 §7.1): o toque nele é o gesto que libera o áudio.
 * Como o `pointerdown` e o `keydown` já liberam antes do `click`, o par anota na janela (antes dos
 * ouvintes do documento) como o áudio estava quando o gesto começou; senão o mesmo toque ligaria e
 * desligaria.
 */
export function ParDeSom({ mudo, setMudo }: { mudo: boolean; setMudo(mudo: boolean): void }) {
  const { liberado, liberar } = useAudioLiberado();
  const antesDoGesto = useRef<boolean | null>(null);

  useEffect(() => {
    const anotar = () => {
      antesDoGesto.current = tocadorDaPagina().liberado();
    };
    const esquecer = () => {
      antesDoGesto.current = null;
    };
    window.addEventListener("pointerdown", anotar, true);
    window.addEventListener("keydown", anotar, true);
    window.addEventListener("click", esquecer);
    return () => {
      window.removeEventListener("pointerdown", anotar, true);
      window.removeEventListener("keydown", anotar, true);
      window.removeEventListener("click", esquecer);
    };
  }, []);

  return (
    <AcaoEstado
      ligado={liberado && !mudo}
      acoes={ACOES_SOM}
      estados={ESTADOS_SOM}
      onMudar={(ligar) => {
        // sem áudio ainda, a tecla dizia LIGAR: o toque liga, mesmo que já a tenha virado
        if (!(antesDoGesto.current ?? liberado)) {
          liberar();
          setMudo(false);
        } else setMudo(!ligar);
      }}
    />
  );
}
