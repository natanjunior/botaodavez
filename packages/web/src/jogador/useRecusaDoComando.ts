import { useCallback, useRef, useState } from "react";
import type { ErroContado, RecusaContada } from "../conexao/useJogo.ts";

/**
 * Só a recusa (ou o erro) que chegou depois do comando que esta tela mandou: o `n` vigente no
 * envio é a marca. `limpar` esconde os dois até o próximo envio.
 */
export function useRecusaDoComando(
  ultimaRecusa: RecusaContada | null,
  ultimoErro: ErroContado | null,
): {
  marcarEnvio(): void;
  limpar(): void;
  recusa: RecusaContada | null;
  erro: ErroContado | null;
} {
  const vigente = useRef({ recusa: 0, erro: 0 });
  vigente.current = { recusa: ultimaRecusa?.n ?? 0, erro: ultimoErro?.n ?? 0 };
  const [marca, setMarca] = useState<{ recusa: number; erro: number } | null>(null);

  const marcarEnvio = useCallback(() => setMarca(vigente.current), []);
  const limpar = useCallback(() => setMarca(null), []);

  return {
    marcarEnvio,
    limpar,
    recusa: marca && ultimaRecusa && ultimaRecusa.n > marca.recusa ? ultimaRecusa : null,
    erro: marca && ultimoErro && ultimoErro.n > marca.erro ? ultimoErro : null,
  };
}
