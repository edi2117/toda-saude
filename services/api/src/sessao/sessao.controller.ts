import { randomUUID } from "node:crypto";
import { Body, Controller, Delete, Post, Put, Req, Res } from "@nestjs/common";
import { Client } from "pg";
import { urlDoBanco } from "../db/migrar";
import { gravarSessao, lerSessao, removerSessao } from "./redis";
import { papelCorresponde, pedirToken } from "./token";

const MENSAGEM_CREDENCIAIS = "E-mail ou senha não conferem.";
const MENSAGEM_INATIVA = "Esta conta está inativa.";

type Usuario = { id: string; tipo: string; situacao: string };
type Ficha = { id: string; situacao: string };

function lerEntrada(body: unknown): { email: string; senha: string } | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const campos = body as { email?: unknown; senha?: unknown };
  if (typeof campos.email !== "string" || typeof campos.senha !== "string") {
    return null;
  }
  return { email: campos.email, senha: campos.senha };
}

type PedidoHttp = { header(nome: string): string | undefined };
type RespostaHttp = {
  status(codigo: number): { json(corpo: unknown): void };
  setHeader(nome: string, valor: string): void;
};

function cookieSessao(header: string | undefined): string | null {
  if (!header) return null;
  for (const parte of header.split(";")) {
    const [nome, ...resto] = parte.trim().split("=");
    if (nome === "todasaude_sessao") return decodeURIComponent(resto.join("="));
  }
  return null;
}

function responder(
  res: RespostaHttp,
  status: number,
  erro: string,
  mensagem?: string,
): void {
  res.status(status).json(mensagem ? { erro, mensagem } : { erro });
}

@Controller()
export class SessaoController {
  @Post("v1/sessao")
  async entrar(@Body() body: unknown, @Res() res: RespostaHttp): Promise<void> {
    const entrada = lerEntrada(body);
    if (!entrada) {
      responder(res, 401, "credenciais", MENSAGEM_CREDENCIAIS);
      return;
    }
    const email = entrada.email.trim().toLowerCase();
    const client = new Client({ connectionString: urlDoBanco() });
    await client.connect();
    try {
      const usuarios = await client.query<Usuario>(
        "SELECT id, tipo, situacao FROM usuario WHERE email = $1",
        [email],
      );
      const usuario = usuarios.rows[0];
      if (!usuario) {
        responder(res, 401, "credenciais", MENSAGEM_CREDENCIAIS);
        return;
      }
      if (usuario.situacao !== "ativo") {
        responder(res, 403, "conta_inativa", MENSAGEM_INATIVA);
        return;
      }
      let pacienteId: string | null = null;
      if (usuario.tipo === "cidadao") {
        const fichas = await client.query<Ficha>(
          "SELECT id, situacao FROM paciente WHERE usuario_id = $1",
          [usuario.id],
        );
        const ficha = fichas.rows[0];
        if (!ficha) {
          responder(res, 403, "sem_ficha");
          return;
        }
        if (ficha.situacao !== "ativo") {
          responder(res, 403, "conta_inativa", MENSAGEM_INATIVA);
          return;
        }
        pacienteId = ficha.id;
      }
      const token = await pedirToken(email, entrada.senha);
      if (!token.ok) {
        if (token.erro === "autenticacao") {
          responder(res, 503, "autenticacao");
        } else {
          responder(res, 401, "credenciais", MENSAGEM_CREDENCIAIS);
        }
        return;
      }
      const papel = token.papel;
      if (!papel) {
        responder(res, 503, "papel");
        return;
      }
      if (!papelCorresponde(papel, usuario.tipo)) {
        responder(res, 403, "papel_divergente");
        return;
      }
      const id = randomUUID();
      const gravou = await gravarSessao(
        id,
        {
          usuarioId: usuario.id,
          pacienteId,
          papel,
          accessToken: token.accessToken,
        },
        token.expiresIn,
      );
      if (!gravou) {
        responder(res, 503, "redis");
        return;
      }
      res.setHeader(
        "Set-Cookie",
        `todasaude_sessao=${id}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${token.expiresIn}`,
      );
      res.status(200).json({ papel });
    } finally {
      await client.end();
    }
  }

  @Delete("v1/sessao")
  async sair(@Req() req: PedidoHttp, @Res() res: RespostaHttp): Promise<void> {
    const id = cookieSessao(req.header("cookie"));
    if (id) await removerSessao(id);
    res.setHeader("Set-Cookie", "todasaude_sessao=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
    res.status(200).json({ ok: true });
  }

  @Put("v1/sessao/senha")
  async trocarSenha(
    @Req() req: PedidoHttp,
    @Body() body: { senhaNova?: unknown },
    @Res() res: RespostaHttp,
  ): Promise<void> {
    const id = cookieSessao(req.header("cookie"));
    const sessao = id ? await lerSessao(id) : null;
    if (!sessao) {
      responder(res, 401, "sem_sessao", "Sessão inválida.");
      return;
    }
    if (sessao.papel !== "cidadao" || !sessao.pacienteId) {
      responder(res, 403, "sem_permissao", "Só o paciente altera a própria senha.");
      return;
    }
    const senhaNova = typeof body?.senhaNova === "string" ? body.senhaNova : "";
    if (senhaNova.length < 8 || senhaNova.length > 128) {
      responder(res, 400, "senha_invalida", "A senha nova precisa ter de 8 a 128 caracteres.");
      return;
    }
    const client = new Client({ connectionString: urlDoBanco() });
    await client.connect();
    try {
      const linhas = await client.query<{ conta_id: string }>(
        "SELECT conta_id FROM usuario WHERE id = $1",
        [sessao.usuarioId],
      );
      const contaId = linhas.rows[0]?.conta_id;
      if (!contaId) {
        responder(res, 404, "conta_ausente", "Conta não encontrada.");
        return;
      }
      const base = (process.env.AUTENTICACAO_URL ?? "http://autenticacao:4020").replace(/\/$/, "");
      let resposta: Response;
      try {
        resposta = await fetch(`${base}/v1/contas/${encodeURIComponent(contaId)}/senha`, {
          method: "PUT",
          headers: {
            "content-type": "application/json",
            "x-chave-interna": process.env.AUTENTICACAO_CHAVE ?? "",
          },
          body: JSON.stringify({ senha: senhaNova, temporaria: false }),
        });
      } catch {
        responder(res, 503, "autenticacao", "Não foi possível atualizar a senha.");
        return;
      }
      if (!resposta.ok) {
        if (resposta.status === 400) {
          const json = (await resposta.json().catch(() => null)) as {
            codigo?: unknown;
            mensagem?: unknown;
          } | null;
          if (json?.codigo === "senha_repetida") {
            responder(
              res,
              400,
              "senha_repetida",
              typeof json.mensagem === "string"
                ? json.mensagem
                : "A senha nova precisa ser diferente da temporária.",
            );
            return;
          }
        }
        responder(res, 503, "autenticacao", "Não foi possível atualizar a senha.");
        return;
      }
      res.status(200).json({ ok: true });
    } finally {
      await client.end();
    }
  }
}
