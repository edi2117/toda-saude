"use client";

import { useState, type FormEvent } from "react";
import { redefinirSenha } from "../../../cadastros/profissionais/credencial";

export function Formulario() {
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setEnviando(true);
    const ok = await redefinirSenha(login, senha);
    setEnviando(false);
    setMensagem(ok ? "Senha atualizada. Volte e entre com ela." : "Não foi possível atualizar a senha.");
  }

  return (
    <section>
      <div className="panel">
        <form onSubmit={aoEnviar}>
          <p className="kicker">Redefinição de senha</p>
          <h1>Esqueci a senha</h1>
          <p className="lead">
            Esta tela só funciona no ambiente de desenvolvimento e só para login de paciente. O
            paciente recupera a senha pelo app. Profissional pede a senha nova em &quot;Esqueci a
            senha&quot;, na entrada do atendimento. Admin e gestor pedem a quem opera o sistema.
          </p>
          {mensagem ? <p className={mensagem.startsWith("Senha") ? "hint" : "erro"}>{mensagem}</p> : null}
          <label htmlFor="login">Login</label>
          <input
            id="login"
            type="text"
            autoComplete="username"
            value={login}
            onChange={(evento) => setLogin(evento.target.value)}
          />
          <label htmlFor="senha">Senha nova</label>
          <input
            id="senha"
            type="password"
            autoComplete="new-password"
            value={senha}
            onChange={(evento) => setSenha(evento.target.value)}
          />
          <button className="btn primary submit" type="submit" disabled={enviando}>
            Guardar senha
          </button>
          <p className="hint">
            <a href="/entrar">Voltar ao login</a>
          </p>
        </form>
      </div>
    </section>
  );
}
