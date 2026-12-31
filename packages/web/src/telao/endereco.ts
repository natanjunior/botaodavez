/**
 * O endereço à vista no telão (DT-13): sem o protocolo e com a porta só quando não é a padrão
 * (`URL.host`), sem a barra do fim.
 */
export function enderecoVisivel(url: string): string {
  const u = new URL(url);
  const caminho = u.pathname.replace(/\/+$/, "");
  return `${u.host}${caminho}`;
}
