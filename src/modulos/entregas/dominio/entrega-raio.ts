import type {
  Coordenadas,
  DetalheErro,
  FaixaDistancia,
} from '../../../contratos';
import {
  ErroAplicacao,
  fabricaErro,
} from '../../../compartilhado/erros/erro-aplicacao';

/**
 * Raio de entrega (RF11, p7): o teto da última faixa, que nunca é gravado. `null` enquanto a loja
 * não tem faixas. As faixas guardadas estão em ordem crescente de teto.
 */
export function raioDe(faixas: readonly FaixaDistancia[]): number | null {
  const ultima = faixas.at(-1);
  return ultima === undefined ? null : ultima.tetoMetros;
}

/** O que falta para o modo raio valer: o Ponto da loja e/ou ao menos uma faixa (p11, p17). */
export type FaltaDoRaio = 'pontoLoja' | 'faixas';

const MENSAGENS_FALTA: Record<FaltaDoRaio, string> = {
  pontoLoja: 'Confirme no mapa o ponto da loja.',
  faixas: 'Cadastre pelo menos uma faixa de distância.',
};

export function faltasParaAtivarRaio(configuracao: {
  readonly pontoLoja: Coordenadas | null;
  readonly faixas: readonly FaixaDistancia[];
}): readonly FaltaDoRaio[] {
  const faltas: FaltaDoRaio[] = [];
  if (configuracao.pontoLoja === null) faltas.push('pontoLoja');
  if (configuracao.faixas.length === 0) faltas.push('faixas');
  return faltas;
}

/** Ativar o raio sem o que ele exige (RF11): um detalhe por falta, com o campo da tela. */
export function modoRaioIncompleto(
  faltas: readonly FaltaDoRaio[],
): ErroAplicacao {
  const detalhes: DetalheErro[] = faltas.map((campo) => ({
    campo,
    mensagem: MENSAGENS_FALTA[campo],
  }));
  return new ErroAplicacao(
    'MODO_RAIO_INCOMPLETO',
    'Para entregar por distância, confirme o ponto da loja e cadastre as faixas.',
    detalhes,
  );
}

/** Rota do modo bairro chamada com a loja no modo raio (p14, S6-14). */
export const modoEntregaDiferente = fabricaErro(
  'MODO_ENTREGA_DIFERENTE',
  'A forma de calcular a entrega desta loja mudou. Confira o endereço e a taxa.',
);
