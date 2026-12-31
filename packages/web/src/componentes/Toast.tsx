import { Toast } from "radix-ui";
import { createContext, type ReactNode, useContext, useMemo, useRef, useState } from "react";
import { Icone, type NomeIcone } from "./Icone.tsx";
import "./Toast.css";

const DURACAO_MS = 3000;

type Retorno = { mostrar(texto: string, icone?: NomeIcone): void };
type Placa = { texto: string; icone: NomeIcone; vez: number };

const Contexto = createContext<Retorno | null>(null);

/** O retorno curto de uma ação ("Link copiado"). Só dentro do `ProvedorToast`. */
export function useToast(): Retorno {
  const retorno = useContext(Contexto);
  if (retorno === null) throw new Error("useToast fora do ProvedorToast");
  return retorno;
}

/**
 * As placas no canto de baixo, que somem sozinhas. O texto repetido troca a placa (a `vez` nova
 * remonta: recomeça o tempo e o anúncio). Quem anuncia é o `role="status"` do próprio Radix.
 */
export function ProvedorToast({ children }: { children: ReactNode }) {
  const [placas, setPlacas] = useState<Placa[]>([]);
  const vez = useRef(0);
  const retorno = useMemo<Retorno>(
    () => ({
      mostrar(texto, icone = "certo") {
        vez.current += 1;
        const nova = { texto, icone, vez: vez.current };
        setPlacas((antes) => [...antes.filter((placa) => placa.texto !== texto), nova]);
      },
    }),
    [],
  );

  return (
    <Contexto.Provider value={retorno}>
      <Toast.Provider duration={DURACAO_MS} label="Aviso">
        {children}
        {placas.map((placa) => (
          <Toast.Root
            key={placa.vez}
            // "background": anúncio educado, sem cortar o que o leitor de tela está dizendo
            type="background"
            className="toast"
            onOpenChange={(aberta) => {
              if (!aberta) setPlacas((antes) => antes.filter((outra) => outra.vez !== placa.vez));
            }}
          >
            <span className="toast-janela">
              <Icone nome={placa.icone} />
            </span>
            <Toast.Title className="toast-texto">{placa.texto}</Toast.Title>
          </Toast.Root>
        ))}
        {/* sem o atalho F8 do Radix: a mesa não tem atalhos de teclado (R2 §6.5) */}
        <Toast.Viewport className="toast-canto" hotkey={[]} label="Avisos" />
      </Toast.Provider>
    </Contexto.Provider>
  );
}
