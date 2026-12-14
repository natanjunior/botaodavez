import { TextoFixo } from "./TextoFixo";
import "./LuzTexto.css";

/** Luz só ligada ou desligada. O texto diz o estado, e a luz é desenho. */
export function LuzTexto({
  ligada,
  textos = ["ONLINE", "OFFLINE"],
}: {
  ligada: boolean;
  textos?: readonly [ligada: string, desligada: string];
}) {
  return (
    <span className="luz">
      <span className={ligada ? "luz-ponto luz-ligada" : "luz-ponto"} aria-hidden="true" />
      <TextoFixo opcoes={textos} atual={ligada ? textos[0] : textos[1]} />
    </span>
  );
}
