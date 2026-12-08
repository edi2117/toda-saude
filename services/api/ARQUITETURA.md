# Arquitetura da API

A API é hexagonal. Cada módulo de negócio nasce com o mesmo corte.

```
src/<modulo>/
  dominio/        tipos, regras e portas
  aplicacao/      casos de uso
  adaptadores/
    http/         controllers Nest
    persistencia/ SQL
    keycloak/     quando o módulo fala com a identidade
src/compartilhado/  pool, migração, erro e o health
```

`dominio` não importa Nest, `pg` nem HTTP. `aplicacao` só enxerga portas. SQL, Keycloak e controller ficam nos adaptadores.

Os apps Next.js não seguem esse corte. Eles falam com a API pelo `packages/api-client`.

O próximo módulo (cidadão, consulta, campanha) nasce assim. Não se cria pasta vazia antes do caso de uso.
