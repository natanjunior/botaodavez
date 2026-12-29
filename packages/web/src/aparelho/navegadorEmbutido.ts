/**
 * O navegador de dentro de outro app (spec R1 §7.4, J-06): o link aberto no Instagram, no Facebook
 * ou no TikTok roda num navegador com o `localStorage` separado do Chrome e do Safari, e a pessoa
 * vira outra ao voltar pelo navegador do celular. A lista das assinaturas do `userAgent` mora só
 * aqui.
 */
export const ASSINATURAS_EMBUTIDO: readonly RegExp[] = [
  /FBAN|FBAV|FB_IAB/,
  /Instagram/,
  /Line\//,
  /MicroMessenger/,
  /TikTok|musical_ly|BytedanceWebview/,
  /Twitter/,
  /LinkedInApp/,
  /Snapchat/,
];

/** O `userAgent` é de um navegador embutido num app. */
export function navegadorEmbutido(userAgent: string): boolean {
  return ASSINATURAS_EMBUTIDO.some((assinatura) => assinatura.test(userAgent));
}
