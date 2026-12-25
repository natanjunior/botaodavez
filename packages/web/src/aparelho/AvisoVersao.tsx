import { Aviso } from "../componentes/Aviso.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { ATUALIZAR, ATUALIZE_O_APP_TEXTO, VERSAO_NOVA } from "../jogador/textos.ts";
import { useAbaOcupada } from "./abas.ts";
import { useVersaoNova } from "./versao.ts";

/**
 * O aviso de versão nova de cada tela (spec E6 §6.5, D-85, D-92). A tela diz se recarregar agora
 * tira alguém de algo (`livre`, pelas regras de `momento.ts`) e se há rodada em andamento; esta aba
 * anuncia às outras se está ocupada, e a ATUALIZAR só aparece se nenhuma outra está.
 *
 * - **precisaAtualizar** (o servidor mandou um retrato que este app não conhece) ou **app quebrado**
 *   (um pedaço do app sumiu): "Atualize o app para continuar jogando.", fora da rodada, também para
 *   o escalado (o jogo não anda sem ela). A tecla aparece com a versão nova esperando; no app
 *   quebrado, ela só recarrega, e por isso respeita o `livre`.
 * - **versão nova** esperando: "Tem versão nova do Botão da Vez.", só com `livre`.
 * - Nada no resto: quando `livre` vira `false` com o aviso na tela, ele some, e volta depois.
 */
export function AvisoVersao({
  livre,
  semRodada,
  precisaAtualizar,
}: {
  livre: boolean;
  semRodada: boolean;
  precisaAtualizar: boolean;
}) {
  const outraOcupada = useAbaOcupada(!livre);
  const { disponivel, appQuebrado, atualizar } = useVersaoNova();
  const tecla = (
    <Tecla cor="cinzaEscura" onClick={atualizar}>
      {ATUALIZAR}
    </Tecla>
  );

  if ((precisaAtualizar || appQuebrado) && semRodada) {
    const comTecla = !outraOcupada && ((precisaAtualizar && disponivel) || (appQuebrado && livre));
    return (
      <Aviso tipo="info" texto={ATUALIZE_O_APP_TEXTO} {...(comTecla ? { acao: tecla } : {})} />
    );
  }
  if (disponivel && livre && !outraOcupada) {
    return <Aviso tipo="info" texto={VERSAO_NOVA} acao={tecla} />;
  }
  return null;
}
