import { Avatar, Style, type StyleDefinition } from "@dicebear/core/lite";

export const ESTILOS_AVATAR = ["fun-emoji"] as const;
export type EstiloAvatar = (typeof ESTILOS_AVATAR)[number];

/** `estilo` é `string` porque vem do que foi gravado, e o estilo pode ter sido cortado depois. */
export type DadosAvatar = { estilo: string; semente: string };

export const NOME_ESTILO: Record<EstiloAvatar, string> = { "fun-emoji": "Emojis" };

export type Credito = {
  obra: string;
  autor: string;
  licenca: string;
  urlObra: string;
  urlLicenca: string;
};

/** Copiado de `meta` no JSON de @dicebear/styles 11.2.0. */
export const CREDITOS: Record<EstiloAvatar, Credito> = {
  "fun-emoji": {
    obra: "Fun Emoji Set",
    autor: "Davis Uche",
    licenca: "CC BY 4.0",
    urlObra: "https://www.figma.com/community/file/968125295144990435",
    urlLicenca: "https://creativecommons.org/licenses/by/4.0/",
  },
};

const ESTILO_PADRAO: EstiloAvatar = "fun-emoji";

type Modulo = { default: unknown };

/** O desenho dos emojis vem num JSON à parte: só baixa quando alguém pede. */
const CARREGAR: Record<EstiloAvatar, () => Promise<Modulo>> = {
  "fun-emoji": () => import("@dicebear/styles/fun-emoji.json"),
};

const cache = new Map<EstiloAvatar, Promise<Style>>();

export function estiloConhecido(estilo: string): estilo is EstiloAvatar {
  return (ESTILOS_AVATAR as readonly string[]).includes(estilo);
}

/** Estilo gravado que deixou de existir vira o padrão, com a mesma semente. */
export function estiloValido(estilo: string): EstiloAvatar {
  return estiloConhecido(estilo) ? estilo : ESTILO_PADRAO;
}

function carregarEstilo(estilo: EstiloAvatar): Promise<Style> {
  const guardado = cache.get(estilo);
  if (guardado) return guardado;
  const promessa = CARREGAR[estilo]().then((m) => new Style(m.default as StyleDefinition));
  cache.set(estilo, promessa);
  // Falha não fica guardada: a próxima chamada tenta de novo.
  promessa.catch(() => {
    if (cache.get(estilo) === promessa) cache.delete(estilo);
  });
  return promessa;
}

export async function gerarAvatar(dados: DadosAvatar): Promise<string> {
  const estilo = await carregarEstilo(estiloValido(dados.estilo));
  return new Avatar(estilo, { seed: dados.semente }).toDataUri();
}
