export function clienteEscolhidoInicial(clientes: readonly { id: string }[]): string {
  return clientes.length === 1 ? clientes[0].id : "";
}

export function unidadesDoCliente<T extends { clienteId: string }>(
  unidades: readonly T[],
  clienteId: string,
): T[] {
  if (!clienteId) return [];
  return unidades.filter((unidade) => unidade.clienteId === clienteId);
}

export function corpoComCliente<T extends object>(
  corpo: T,
  clienteId: string,
): T | (T & { clienteId: string }) {
  if (!clienteId) return corpo;
  return { ...corpo, clienteId };
}
