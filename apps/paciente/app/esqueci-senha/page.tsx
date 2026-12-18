"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4010";

type ChavePergunta = "nascimento" | "cpf" | "telefone" | "cns" | "nomeMae";

type Pergunta = {
  chave: ChavePergunta;
  texto: string;
};

type Etapa = "email" | "pergunta" | "senha" | "bloqueado" | "sucesso";

const DICAS: Record<ChavePergunta, string> = {
  nascimento: "DD/MM/AAAA",
  cpf: "000.000.000-00",
  telefone: "(11) 99999-9999",
  cns: "15 dígitos",
  nomeMae: "Nome completo da mãe",
};

const MENSAGEM_EQUIPE =
  "Fale com a equipe da sua unidade de saúde, caso tenha dúvidas. A equipe gera uma nova senha temporária para você entrar no app e criar a sua senha.";

export default function EsqueciSenha() {
  const router = useRouter();
  const [etapa, setEtapa] = useState<Etapa>("email");
  const [email, setEmail] = useState("");
  const [desafio, setDesafio] = useState("");
  const [pergunta, setPergunta] = useState<Pergunta | null>(null);
  const [resposta, setResposta] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function pedirPergunta(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const valorEmail = email.trim();
    if (!valorEmail) {
      setErro("Informe o e-mail.");
      return;
    }
    setErro("");
    setEnviando(true);
    try {
      const retorno = await fetch(`${api}/v1/senha/pergunta`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: valorEmail }),
      });
      const corpo = (await retorno.json().catch(() => null)) as {
        erro?: string;
        desafio?: string;
        pergunta?: Pergunta;
        mensagem?: string;
      } | null;
      if (!retorno.ok) {
        if (corpo?.erro === "bloqueado") {
          setEtapa("bloqueado");
          setErro(corpo.mensagem ?? MENSAGEM_EQUIPE);
          return;
        }
        setErro(corpo?.mensagem ?? "Não foi possível iniciar a recuperação. Tente novamente.");
        return;
      }
      if (!corpo?.desafio || !corpo.pergunta) {
        setErro("Não foi possível iniciar a recuperação. Tente novamente.");
        return;
      }
      setDesafio(corpo.desafio);
      setPergunta(corpo.pergunta);
      setResposta("");
      setEtapa("pergunta");
    } catch {
      setErro("Não foi possível iniciar a recuperação. Verifique a conexão e tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  async function responderPergunta(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!resposta.trim()) {
      setErro("Informe a resposta.");
      return;
    }
    setErro("");
    setEnviando(true);
    try {
      const retorno = await fetch(`${api}/v1/senha/responder`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ desafio, resposta }),
      });
      const corpo = (await retorno.json().catch(() => null)) as {
        erro?: string;
        mensagem?: string;
        restantes?: number;
      } | null;
      if (!retorno.ok) {
        if (corpo?.erro === "bloqueado") {
          setDesafio("");
          setEtapa("bloqueado");
          setErro(corpo.mensagem ?? MENSAGEM_EQUIPE);
          return;
        }
        const restantes =
          typeof corpo?.restantes === "number"
            ? ` Você ainda tem ${corpo.restantes} tentativa(s).`
            : "";
        setErro((corpo?.mensagem ?? "Resposta incorreta. Tente novamente.") + restantes);
        return;
      }
      setErro("");
      setEtapa("senha");
    } catch {
      setErro("Não foi possível validar a resposta. Verifique a conexão e tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  async function salvarNovaSenha(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    if (senha.length < 8 || senha.length > 128) {
      setErro("A senha nova precisa ter de 8 a 128 caracteres.");
      return;
    }
    if (senha !== confirmacao) {
      setErro("As senhas não conferem.");
      return;
    }
    setEnviando(true);
    try {
      const retorno = await fetch(`${api}/v1/senha/redefinir`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ desafio, senhaNova: senha }),
      });
      const corpo = (await retorno.json().catch(() => null)) as { mensagem?: string } | null;
      if (!retorno.ok) {
        setErro(corpo?.mensagem ?? "Não foi possível alterar a senha. Tente novamente.");
        return;
      }
      setSenha("");
      setConfirmacao("");
      setEtapa("sucesso");
    } catch {
      setErro("Não foi possível alterar a senha. Verifique a conexão e tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="login-screen">
      <section className="login-card" aria-labelledby="titulo-esqueci-senha">
        <div className="login-brand">
          <div className="brand-mark" aria-hidden="true">TS</div>
          <div>
            <strong>Toda Saúde</strong>
            <span>App do paciente</span>
          </div>
        </div>
        <p className="login-eyebrow">Recuperar acesso</p>

        {etapa === "email" ? (
          <>
            <h1 id="titulo-esqueci-senha">Esqueceu a senha?</h1>
            <p className="login-lead">
              Informe o e-mail cadastrado no app para responder a uma pergunta de segurança.
            </p>
            <form onSubmit={pedirPergunta} noValidate>
              <div className="field">
                <label htmlFor="email-recuperacao">E-mail</label>
                <input
                  id="email-recuperacao"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="seu@email.com"
                  value={email}
                  disabled={enviando}
                  onChange={(evento) => setEmail(evento.target.value)}
                />
              </div>
              {erro ? <p className="login-error" role="alert">{erro}</p> : null}
              <button className="login-btn" type="submit" disabled={enviando}>
                {enviando ? "Verificando…" : "Continuar"}
              </button>
            </form>
          </>
        ) : null}

        {etapa === "pergunta" && pergunta ? (
          <>
            <h1 id="titulo-esqueci-senha">Responda à pergunta</h1>
            <p className="login-lead">
              Para continuar, responda: <strong>{pergunta.texto}</strong>
            </p>
            <form onSubmit={responderPergunta} noValidate>
              <div className="field">
                <label htmlFor="resposta-pergunta">Resposta</label>
                <input
                  id="resposta-pergunta"
                  name="resposta"
                  type="text"
                  autoComplete="off"
                  placeholder={DICAS[pergunta.chave]}
                  value={resposta}
                  disabled={enviando}
                  onChange={(evento) => setResposta(evento.target.value)}
                />
              </div>
              {erro ? <p className="login-error" role="alert">{erro}</p> : null}
              <button className="login-btn" type="submit" disabled={enviando}>
                {enviando ? "Validando…" : "Responder"}
              </button>
            </form>
          </>
        ) : null}

        {etapa === "senha" ? (
          <>
            <h1 id="titulo-esqueci-senha">Crie sua nova senha</h1>
            <p className="login-lead">Resposta correta. Agora defina a senha que você vai usar para entrar.</p>
            <form onSubmit={salvarNovaSenha} noValidate>
              <div className="field">
                <label htmlFor="nova-senha-recuperacao">Nova senha</label>
                <input
                  id="nova-senha-recuperacao"
                  name="nova-senha"
                  type="password"
                  autoComplete="new-password"
                  placeholder="De 8 a 128 caracteres"
                  value={senha}
                  disabled={enviando}
                  onChange={(evento) => setSenha(evento.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="confirmar-senha-recuperacao">Repita a nova senha</label>
                <input
                  id="confirmar-senha-recuperacao"
                  name="confirmar-senha"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Repita a senha"
                  value={confirmacao}
                  disabled={enviando}
                  onChange={(evento) => setConfirmacao(evento.target.value)}
                />
              </div>
              {erro ? <p className="login-error" role="alert">{erro}</p> : null}
              <button className="login-btn" type="submit" disabled={enviando}>
                {enviando ? "Salvando…" : "Salvar nova senha"}
              </button>
            </form>
          </>
        ) : null}

        {etapa === "bloqueado" ? (
          <>
            <h1 id="titulo-esqueci-senha">Fale com a equipe</h1>
            <p className="login-lead">{erro}</p>
          </>
        ) : null}

        {etapa === "sucesso" ? (
          <>
            <h1 id="titulo-esqueci-senha">Senha alterada</h1>
            <p className="login-lead">Sua senha foi alterada. Entre com a nova senha.</p>
            <button className="login-btn" type="button" onClick={() => router.push("/entrar")}>
              Entrar
            </button>
          </>
        ) : null}

        {etapa !== "sucesso" ? (
          <p className="login-forgot">
            <a href="/entrar">Voltar ao login</a>
          </p>
        ) : null}
      </section>
    </main>
  );
}
