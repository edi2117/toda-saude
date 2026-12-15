import { Controller, Get, Req, Res } from "@nestjs/common";
import { Client } from "pg";
import { urlDoBanco } from "../db/migrar";
import { lerSessao } from "../sessao/redis";

type Ficha = {
  id: string;
  nome: string;
  nascimento: string;
  cpf: string;
  telefone: string;
  email: string;
  logradouro: string;
  numero: string;
  bairro: string;
  municipio: string;
  cns: string | null;
  tipo_sanguineo: string | null;
  origem: string;
  situacao: string;
};

type PedidoHttp = { header(nome: string): string | undefined };
type RespostaHttp = { status(codigo: number): { json(corpo: unknown): void } };

function cookieSessao(header: string | undefined): string | null {
  if (!header) {
    return null;
  }
  for (const parte of header.split(";")) {
    const [nome, ...resto] = parte.trim().split("=");
    if (nome === "todasaude_sessao") {
      return decodeURIComponent(resto.join("="));
    }
  }
  return null;
}

@Controller()
export class EuController {
  @Get("v1/eu/cadastro")
  async ler(@Req() req: PedidoHttp, @Res() res: RespostaHttp): Promise<void> {
    const id = cookieSessao(req.header("cookie"));
    const sessao = id ? await lerSessao(id) : null;
    if (!sessao) {
      res.status(401).json({ erro: "sem_sessao" });
      return;
    }
    if (sessao.papel !== "cidadao" || !sessao.pacienteId) {
      res.status(403).json({ erro: "sem_permissao" });
      return;
    }
    const client = new Client({ connectionString: urlDoBanco() });
    await client.connect();
    try {
      const lido = await client.query<Ficha>(
        `SELECT id, nome, to_char(nascimento, 'YYYY-MM-DD') AS nascimento,
                cpf, telefone, email, logradouro, numero, bairro, municipio,
                cns, tipo_sanguineo, origem, situacao
         FROM paciente WHERE id = $1`,
        [sessao.pacienteId],
      );
      const ficha = lido.rows[0];
      if (!ficha || ficha.situacao !== "ativo") {
        res.status(403).json({ erro: "conta_inativa" });
        return;
      }
      res.status(200).json({
        id: ficha.id,
        nome: ficha.nome,
        nascimento: ficha.nascimento,
        cpf: ficha.cpf,
        telefone: ficha.telefone,
        email: ficha.email,
        logradouro: ficha.logradouro,
        numero: ficha.numero,
        bairro: ficha.bairro,
        municipio: ficha.municipio,
        cns: ficha.cns,
        tipoSanguineo: ficha.tipo_sanguineo,
        fotoUrl: null,
        origem: ficha.origem,
        situacao: ficha.situacao,
      });
    } finally {
      await client.end();
    }
  }
}
