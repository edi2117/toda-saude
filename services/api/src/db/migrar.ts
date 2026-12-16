export function urlDoBanco(): string {
  return (
    process.env.DATABASE_URL ??
    "postgresql://todasaude:todasaude@127.0.0.1:5432/todasaude"
  );
}
