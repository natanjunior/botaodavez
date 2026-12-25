import { type FormEvent, useState } from "react";
import { Aviso } from "../componentes/Aviso.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { CampoTexto } from "../componentes/CampoTexto.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import type { ResultadoEntrar, Sessao } from "./sessao.ts";
import {
  AJUDA_CONTA,
  CAMPO_EMAIL,
  CAMPO_SENHA,
  ENTRAR,
  ENTRAR_COMO_ORGANIZADOR,
  textoDoErroEntrar,
} from "./textos.ts";
import "./organizador.css";

/**
 * Entrar como organizador (T7, CEN-01): e-mail e senha, sem cadastro (D-54, D-70). O erro fica
 * embaixo do formulário até a próxima tentativa; quem troca esta tela pelo conteúdo é o portão.
 */
export function TelaLogin({ sessao }: { sessao: Pick<Sessao, "entrar"> }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [esperando, setEsperando] = useState(false);
  const [erro, setErro] = useState<Exclude<ResultadoEntrar, "ok"> | null>(null);
  const vazio = email.trim() === "" || senha === "";

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (vazio || esperando) return;
    setEsperando(true);
    setErro(null);
    const resultado = await sessao
      .entrar(email.trim(), senha)
      .catch((): ResultadoEntrar => "indisponivel");
    setEsperando(false);
    if (resultado !== "ok") setErro(resultado);
  }

  return (
    <div className="organizador-login">
      <Bloco titulo={ENTRAR_COMO_ORGANIZADOR}>
        <div className="organizador-pilha">
          <form className="organizador-pilha" onSubmit={enviar}>
            <CampoTexto
              rotulo={CAMPO_EMAIL}
              tipo="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <CampoTexto
              rotulo={CAMPO_SENHA}
              tipo="password"
              autoComplete="current-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
            />
            <Tecla
              type="submit"
              cor="laranja"
              altura="g"
              aria-disabled={vazio}
              carregando={esperando}
            >
              {ENTRAR}
            </Tecla>
          </form>
          {erro !== null && <Aviso tipo="alerta" texto={textoDoErroEntrar(erro)} />}
          <p className="organizador-ajuda">{AJUDA_CONTA}</p>
        </div>
      </Bloco>
    </div>
  );
}
