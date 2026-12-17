export function dobra(expressao: string): string {
  return (
    `translate(lower(normalize(btrim(${expressao}), NFC)), ` +
    `'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')`
  );
}
