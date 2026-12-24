import { Bloco } from "@/componentes/Bloco";

const CORPOS = [
  { corpo: "bege", nome: "Bege" },
  { corpo: "chumbo", nome: "Chumbo" },
] as const;

export function Material() {
  return (
    <div className="vt-corpos">
      {CORPOS.map(({ corpo, nome }) => (
        <div key={corpo} className="vt-corpo" data-corpo={corpo}>
          <p className="vt-suave">Fundo da página, com texto de apoio.</p>
          <Bloco titulo={nome}>
            <p>O plástico das peças, com texto comum.</p>
            <p className="vt-suave">Texto de apoio.</p>
            <p className="vt-erro">Texto de erro.</p>
            <div className="vt-linha" />
            <p className="vt-suave">Linha, só para separar.</p>
            <div className="vt-rebaixo">
              <p className="vt-nome">Rebaixo</p>
              <p className="vt-suave">Onde a pessoa digita.</p>
            </div>
          </Bloco>
        </div>
      ))}
    </div>
  );
}
