<#assign site = "http://localhost:3013">
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Gestão de Saúde — login</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
  <link href="${url.resourcesPath}/css/login.css" rel="stylesheet">
</head>
<body>
<header class="top">
  <a class="brand" href="${site}/">
    <strong>Gestão de Saúde</strong>
    <span>Empresa, município, condomínio ou bairro</span>
  </a>
  <nav class="nav" aria-label="Site público">
    <a href="${site}/">Home</a>
    <a href="${site}/quem-somos">Quem somos</a>
    <a class="on" href="${url.loginUrl}" aria-current="page">Entrar</a>
    <a class="cta" href="${site}/cadastrar">Cadastrar</a>
  </nav>
</header>
<main>
  <form class="panel" id="kc-form-login" action="${url.loginAction}" method="post">
    <p class="kicker">Acesso da Gestão</p>
    <h1>Entrar</h1>
    <p class="lead">Use o e-mail de quem administra a empresa, o município, o condomínio ou o bairro.</p>
    <#if message?has_content>
      <p class="erro" role="alert">${kcSanitize(message.summary)?no_esc}</p>
    </#if>
    <#if !usernameHidden??>
      <label for="username">E-mail</label>
      <input id="username" name="username" type="text" autocomplete="username" autofocus value="${(login.username!'')}" />
    </#if>
    <label for="password">Senha</label>
    <input id="password" name="password" type="password" autocomplete="current-password" />
    <input type="hidden" id="id-hidden-input" name="credentialId" <#if auth.selectedCredential?has_content>value="${auth.selectedCredential}"</#if> />
    <button class="btn primary submit" name="login" id="kc-login" type="submit">Entrar</button>
    <p class="hint">Ainda não tem acesso? <a href="${site}/cadastrar">Cadastre o seu grupo</a>.</p>
  </form>
</main>
<footer>
  <span>Gestão de Saúde · protótipo do site público</span>
  <span>Para a empresa, o município, o condomínio ou o bairro</span>
</footer>
</body>
</html>
