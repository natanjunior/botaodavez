import { useEffect, useState } from "react";
import { type DadosAvatar, gerarAvatar } from "./estilos";
import "./Avatar.css";

/** Decorativo: o nome do jogador já está ao lado. Carregando ou com falha, fica o quadrado neutro. */
export function Avatar({ dados, tamanho }: { dados: DadosAvatar; tamanho: number }) {
  const chave = `${dados.estilo}\u0000${dados.semente}`;
  const [pronto, setPronto] = useState<{ chave: string; src: string } | null>(null);

  useEffect(() => {
    let atual = true;
    gerarAvatar({ estilo: dados.estilo, semente: dados.semente }).then(
      (src) => {
        if (atual) setPronto({ chave, src });
      },
      () => {},
    );
    // Troca rápida: a resposta de uma semente antiga nunca sobrescreve a nova.
    return () => {
      atual = false;
    };
  }, [chave, dados.estilo, dados.semente]);

  const medida = { width: `${tamanho}px`, height: `${tamanho}px` };
  if (pronto?.chave !== chave) {
    return <span className="avatar avatar-neutro" style={medida} />;
  }
  return <img className="avatar" style={medida} src={pronto.src} alt="" draggable={false} />;
}
