import type { PortaUsuarios } from "../identidade/dominio/usuarios.ts";
import type { PortasKeycloak } from "../identidade/dominio/portas.ts";
import type { PortaProfissionais } from "../profissionais/dominio/porta.ts";

export type Dependencias = {
  usuarios: PortaUsuarios;
  profissionais: PortaProfissionais;
  portas: PortasKeycloak;
};
