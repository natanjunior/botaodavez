import { type FormEvent, useState } from "react";
import { useOnline } from "../aparelho/useOnline.ts";
import { Aviso } from "../componentes/Aviso.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { CampoTexto } from "../componentes/CampoTexto.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { SEM_INTERNET } from "../jogador/textos.ts";
import type { ResultadoEntrar, Sessao } from "./sessao.ts";
import {
  AJUDA_CONTA,
  CAMPO_EMAIL,
  CAMPO_SENHA,
  EMAIL_INVALIDO,
  ENTRAR,
  ENTRAR_COMO_ORGANIZADOR,
  textoDoErroEntrar,
} from "./textos.ts";
import "./login.css";

/** Algo, um @, um domínio com ponto: o resto quem diz é o Auth. */
const FORMA_DE_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Entrar como organizador (T7, CEN-01): e-mail e senha, sem cadastro (D-54, D-70). O erro fica
 * entre a senha e ENTRAR até a próxima tentativa, e o de e-mail marca o campo (DO-25); quem troca
 * esta tela pelo conteúdo é o portão.
 */
export function TelaLogin({ sessao }: { sessao: Pick<Sessao, "entrar"> }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [esperando, setEsperando] = useState(false);
  const [erro, setErro] = useState<Exclude<ResultadoEntrar, "ok"> | "email" | null>(null);
  const online = useOnline();
  const vazio = email.trim() === "" || senha === "";

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!online || vazio || esperando) return;
    if (!FORMA_DE_EMAIL.test(email.trim())) {
      setErro("email");
      return;
    }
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
          {/* sem o balão do navegador: quem avisa é o `Aviso` */}
          <form className="organizador-pilha" noValidate onSubmit={enviar}>
            <CampoTexto
              rotulo={CAMPO_EMAIL}
              tipo="email"
              autoComplete="username"
              value={email}
              aria-invalid={erro === "email" || undefined}
              onChange={(e) => setEmail(e.target.value)}
            />
            <CampoTexto
              rotulo={CAMPO_SENHA}
              tipo="password"
              autoComplete="current-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
            />
            {/* o erro entre o último campo e ENTRAR, onde o olho já está (DO-25) */}
            {erro !== null && (
              <Aviso
                tipo="alerta"
                texto={erro === "email" ? EMAIL_INVALIDO : textoDoErroEntrar(erro)}
              />
            )}
            <Tecla
              type="submit"
              cor="laranja"
              altura="g"
              aria-disabled={vazio}
              carregando={esperando}
              motivo={online ? undefined : SEM_INTERNET}
            >
              {ENTRAR}
            </Tecla>
          </form>
          {!online && <Aviso tipo="alerta" texto={SEM_INTERNET} />}
          <p className="organizador-ajuda">{AJUDA_CONTA}</p>
        </div>
      </Bloco>
    </div>
  );
}
