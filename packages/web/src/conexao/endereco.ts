/**
 * O endereço como a pessoa digita: host (com a porta só se não for a padrão) e caminho, sem o
 * protocolo e sem a barra final. `"https://botaodavez.app/KHEAM"` → `"botaodavez.app/KHEAM"`.
 */
export function enderecoVisivel(url: string): string {
  const u = new URL(url);
  return `${u.host}${u.pathname}`.replace(/\/+$/, "");
}
