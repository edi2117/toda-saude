export type DerivacaoCbo = {
  papel: "medicina" | "enfermagem" | "odontologia" | "apoio";
  conselho: "CRM" | "COREN" | "CRO" | "CREFITO" | "CRFa" | "CRP" | "CRN" | "CRF";
};

const EXATOS: Record<string, DerivacaoCbo> = {
  "223505": { papel: "enfermagem", conselho: "COREN" },
  "322205": { papel: "enfermagem", conselho: "COREN" },
  "322230": { papel: "enfermagem", conselho: "COREN" },
  "223605": { papel: "apoio", conselho: "CREFITO" },
  "223905": { papel: "apoio", conselho: "CREFITO" },
  "223810": { papel: "apoio", conselho: "CRFa" },
  "251510": { papel: "apoio", conselho: "CRP" },
  "223710": { papel: "apoio", conselho: "CRN" },
};

const PREFIXOS: Record<string, DerivacaoCbo> = {
  "2251": { papel: "medicina", conselho: "CRM" },
  "2252": { papel: "medicina", conselho: "CRM" },
  "2253": { papel: "medicina", conselho: "CRM" },
  "2232": { papel: "odontologia", conselho: "CRO" },
};

export function derivarCbo(codigo: string): DerivacaoCbo | null {
  return EXATOS[codigo] ?? PREFIXOS[codigo.slice(0, 4)] ?? null;
}
