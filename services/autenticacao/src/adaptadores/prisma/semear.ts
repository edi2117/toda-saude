import type { PrismaClient } from "@prisma/client";
import type { Senhas } from "../../portas/repositorios";

const EMAIL = "gestao@todasaude.local";
const ID_PADRAO = "9fef76cb-4b33-41fc-b771-7667db7c6369";

export async function semearGestao(prisma: PrismaClient, senhas: Senhas) {
  const ja = await prisma.conta.findUnique({ where: { login: "gestao" } });
  if (ja) return;

  let id = ID_PADRAO;
  try {
    const linhas = await prisma.$queryRaw<{ keycloak_id: string }[]>`
      select keycloak_id from usuario where lower(email) = ${EMAIL} limit 1
    `;
    if (linhas[0]?.keycloak_id) id = linhas[0].keycloak_id;
  } catch {
    id = ID_PADRAO;
  }

  await prisma.conta.create({
    data: {
      id,
      login: "gestao",
      email: EMAIL,
      nome: "Semente Gestao",
      papel: "gestao",
      senhaHash: await senhas.gerar("gestao"),
      ativo: true,
      senhaTemporaria: false,
    },
  });
}
