const CORPOS = [
  { corpo: "claro", bege: "claro", nome: "Bege claro" },
  { corpo: "amarelado", bege: "amarelado", nome: "Bege amarelado" },
  { corpo: "chumbo", bege: "claro", nome: "Chumbo" },
] as const;

export function Material() {
  return (
    <div className="vt-corpos">
      {CORPOS.map(({ corpo, bege, nome }) => (
        <div key={corpo} className="vt-corpo" data-corpo={corpo} data-bege={bege}>
          <h3>{nome}</h3>
          <p className="vt-suave">Fundo da página, com texto de apoio.</p>
          <div className="vt-placa">
            <p className="vt-nome">Corpo</p>
            <p>O plástico das peças, com texto comum.</p>
            <p className="vt-suave">Texto de apoio.</p>
            <p className="vt-erro">Texto de erro.</p>
            <div className="vt-linha" />
            <p className="vt-suave">Linha, só para separar.</p>
            <div className="vt-rebaixo">
              <p className="vt-nome">Rebaixo</p>
              <p className="vt-suave">Onde a pessoa digita.</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
