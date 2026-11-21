declare const marcaNomeNormalizado: unique symbol;

/** Nome de cidade ou bairro já passado por `normalizarNomeLugar`: só ele é comparado (RF11). */
export type NomeNormalizado = string & {
  readonly [marcaNomeNormalizado]: true;
};

/** Cidade e bairro normalizados: a chave que identifica a zona de entrega de um endereço. */
export interface LugarNormalizado {
  readonly cidade: NomeNormalizado;
  readonly bairro: NomeNormalizado;
}

/**
 * Forma de comparar cidade e bairro (RF11): sem acentos, em minúsculas, sem espaços nas pontas e
 * com cada sequência de espaços trocada por um só. Hífen e apóstrofo ficam (ARQUITETURA.md, 11.9).
 */
export function normalizarNomeLugar(nome: string): NomeNormalizado {
  return nome
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ') as NomeNormalizado;
}

export function normalizarLugar(
  cidade: string,
  bairro: string,
): LugarNormalizado {
  return {
    cidade: normalizarNomeLugar(cidade),
    bairro: normalizarNomeLugar(bairro),
  };
}
