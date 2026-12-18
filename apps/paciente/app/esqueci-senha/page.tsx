export default function EsqueciSenha() {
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
        <p className="login-eyebrow">Acesso do paciente</p>
        <h1 id="titulo-esqueci-senha">Esqueceu a senha?</h1>
        <p className="login-lead">
          Fale com a equipe da sua unidade de saúde, caso tenha dúvidas. A equipe gera uma nova
          senha temporária para você entrar no app e criar a sua senha.
        </p>
        <p className="login-forgot">
          <a href="/entrar">Voltar ao login</a>
        </p>
      </section>
    </main>
  );
}
