import { Avatar, Style, type StyleDefinition } from "@dicebear/core/lite";

export const ESTILOS_AVATAR = [
  "bottts",
  "adventurer",
  "avataaars",
  "fun-emoji",
  "lorelei",
  "micah",
] as const;
export type EstiloAvatar = (typeof ESTILOS_AVATAR)[number];

/** `estilo` é `string` porque vem do que foi gravado, e o estilo pode ter sido cortado depois. */
export type DadosAvatar = { estilo: string; semente: string };

export const NOME_ESTILO: Record<EstiloAvatar, string> = {
  bottts: "Robôs",
  adventurer: "Aventureiros",
  avataaars: "Bonecos",
  "fun-emoji": "Emojis",
  lorelei: "Traço",
  micah: "Retratos",
};

export type Credito = {
  obra: string;
  autor: string;
  licenca: string;
  urlObra: string;
  urlLicenca: string;
};

/** Copiado de `meta` em cada JSON de @dicebear/styles 11.2.0. */
export const CREDITOS: Record<EstiloAvatar, Credito> = {
  bottts: {
    obra: "Bottts",
    autor: "Pablo Stanley",
    licenca: "livre para uso pessoal e comercial",
    urlObra: "https://bottts.com/",
    urlLicenca: "https://bottts.com/",
  },
  adventurer: {
    obra: "Adventurer",
    autor: "Lisa Wischofsky",
    licenca: "CC BY 4.0",
    urlObra: "https://www.figma.com/community/file/1184595184137881796",
    urlLicenca: "https://creativecommons.org/licenses/by/4.0/",
  },
  avataaars: {
    obra: "Avataaars",
    autor: "Pablo Stanley",
    licenca: "livre para uso pessoal e comercial",
    urlObra: "https://avataaars.com/",
    urlLicenca: "https://avataaars.com/",
  },
  "fun-emoji": {
    obra: "Fun Emoji Set",
    autor: "Davis Uche",
    licenca: "CC BY 4.0",
    urlObra: "https://www.figma.com/community/file/968125295144990435",
    urlLicenca: "https://creativecommons.org/licenses/by/4.0/",
  },
  lorelei: {
    obra: "Lorelei",
    autor: "Lisa Wischofsky",
    licenca: "CC0 1.0",
    urlObra: "https://www.figma.com/community/file/1198749693280469639",
    urlLicenca: "https://creativecommons.org/publicdomain/zero/1.0/",
  },
  micah: {
    obra: "Avatar Illustration System",
    autor: "Micah Lanier",
    licenca: "CC BY 4.0",
    urlObra: "https://www.figma.com/community/file/829741575478342595",
    urlLicenca: "https://creativecommons.org/licenses/by/4.0/",
  },
};

const ESTILO_PADRAO: EstiloAvatar = "bottts";

type Modulo = { default: unknown };

/** Cada estilo é um JSON de 37 a 290 KB: só baixa quando alguém pede. */
const CARREGAR: Record<EstiloAvatar, () => Promise<Modulo>> = {
  bottts: () => import("@dicebear/styles/bottts.json"),
  adventurer: () => import("@dicebear/styles/adventurer.json"),
  avataaars: () => import("@dicebear/styles/avataaars.json"),
  "fun-emoji": () => import("@dicebear/styles/fun-emoji.json"),
  lorelei: () => import("@dicebear/styles/lorelei.json"),
  micah: () => import("@dicebear/styles/micah.json"),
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
