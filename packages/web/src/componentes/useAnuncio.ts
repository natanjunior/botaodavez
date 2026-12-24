import { useEffect, useState } from "react";

/*
 * Leitores de tela (NVDA, VoiceOver do iOS) costumam anunciar só a mudança numa região viva que
 * já existia: se ela nasce junto com o texto, ninguém ouve. Esperar o fim do efeito não basta,
 * porque depois de um toque o React roda o efeito antes de pintar a tela.
 */
const ESPERA_ANUNCIO_MS = 100;

/** Texto para a região viva de uma peça que pode ser montada já com ele: vazio na montagem e, um instante depois, o texto. */
export function useAnuncio(texto: string): string {
  const [montada, setMontada] = useState(false);
  useEffect(() => {
    const espera = setTimeout(() => setMontada(true), ESPERA_ANUNCIO_MS);
    return () => clearTimeout(espera);
  }, []);
  return montada ? texto : "";
}

/** Junta as partes numa frase para o leitor, com um ponto onde a parte não termina pontuada. */
export function frase(partes: readonly (string | undefined)[]): string {
  return partes
    .filter((parte): parte is string => Boolean(parte))
    .map((parte) => (/[.!?…]$/.test(parte) ? parte : `${parte}.`))
    .join(" ");
}
