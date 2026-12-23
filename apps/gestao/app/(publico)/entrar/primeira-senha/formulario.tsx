"use client";

import { useEffect, useState, type FormEvent } from "react";
import { trocarPrimeiraSenha } from "../../../cadastros/profissionais/credencial";
import { esquecerToken, lerToken } from "../../../cadastros/profissionais/sessao";

export function Formulario() {
  const [senhaNova, setSenhaNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState("");
  const [concluido, setConcluido] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!lerToken()) {
      window.location.assign("/entrar");
    }
  }, []);

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    if (!lerToken()) {
      window.location.assign("/entrar");
      return;
    }
    if (senhaNova !== confirmacao) {
      setErro("As senhas não conferem.");
      return;
    }
    if (senhaNova.length < 8 || senhaNova.length > 128) {
      setErro("A senha nova precisa ter de 8 a 128 caracteres.");
      return;
    }
    setEnviando(true);
    const resultado = await trocarPrimeiraSenha(senhaNova);
    setEnviando(false);
    if (!resultado.ok) {
      setErro(resultado.mensagem);
      return;
    }
    esquecerToken();
    setConcluido(true);
  }

  return (
    <section>
      <div className="panel">
        {concluido ? (
          <div>
            <p className="kicker">Acesso da Gestão</p>
            <h1>Primeira senha</h1>
            <p className="hint">Senha atualizada. Entre de novo com ela.</p>
            <p className="hint">
              <a href="/entrar">Entrar</a>
            </p>
          </div>
        ) : (
          <form onSubmit={aoEnviar}>
            <p className="kicker">Acesso da Gestão</p>
            <h1>Primeira senha</h1>
            <p className="lead">Defina uma senha nova de 8 a 128 caracteres para continuar.</p>
            {erro ? <p className="erro">{erro}</p> : null}
            <label htmlFor="senha-nova">Senha nova</label>
            <input
              id="senha-nova"
              name="new-password"
              type="password"
              autoComplete="new-password"
              value={senhaNova}
              onChange={(evento) => setSenhaNova(evento.target.value)}
            />
            <label htmlFor="confirmar-senha">Confirmar senha nova</label>
            <input
              id="confirmar-senha"
              name="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmacao}
              onChange={(evento) => setConfirmacao(evento.target.value)}
            />
            <button className="btn primary submit" type="submit" disabled={enviando}>
              Guardar senha
            </button>
            <p className="hint">
              <a href="/entrar" onClick={() => esquecerToken()}>
                Voltar ao login
              </a>
            </p>
          </form>
        )}
      </div>
    </section>
  );
}
