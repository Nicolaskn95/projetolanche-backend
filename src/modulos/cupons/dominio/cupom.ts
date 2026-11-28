import { FUSO_HORARIO_PADRAO, type DescontoCupom } from '../../../contratos';
import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';
import { fabricaErroDeCampo } from '../../../compartilhado/erros/erro-de-campo';
import { formatarReais } from '../../../compartilhado/formatacao/reais';
import { dataCivilNoFuso } from '../../../compartilhado/tempo/data-civil';

/**
 * Cupom de desconto da loja (ARQUITETURA-BANCO.md, seção 4.12; RF27 e seção 5.5), de valor fixo ou
 * percentual inteiro (resposta E5-1 (a)).
 */
export interface Cupom {
  readonly id: string;
  /** Sempre normalizado: maiúsculas e sem espaços nas pontas. */
  readonly codigo: string;
  readonly desconto: DescontoCupom;
  /** Data civil `AAAA-MM-DD` ou `null` (sem validade). */
  readonly validoAte: string | null;
  readonly subtotalMinimo: number;
  readonly limiteUsos: number | null;
  readonly umUsoPorCliente: boolean;
  readonly usosRealizados: number;
  readonly ativo: boolean;
}

/** O que o lojista informa ao criar ou editar um cupom (RF27). */
export type DadosCupom = Omit<Cupom, 'id' | 'usosRealizados' | 'ativo'>;

/** Código do cupom como se grava e se compara: sem diferenciar maiúsculas (seção 5.5). */
export function normalizarCodigoCupom(codigo: string): string {
  return codigo.trim().toUpperCase();
}

/** Cupom inexistente e cupom de outra loja respondem igual (RNF08, RNF14). */
export const cupomNaoEncontrado = fabricaErro(
  'CUPOM_NAO_ENCONTRADO',
  'Cupom não encontrado.',
);

/** Seção 5.5: o código é único por loja, sem diferenciar maiúsculas. */
export const cupomCodigoDuplicado = fabricaErroDeCampo(
  'CUPOM_CODIGO_DUPLICADO',
  'Já existe um cupom com este código.',
  'codigo',
  'Já existe um cupom com este código.',
);

/** Resultado da avaliação do cupom para um pedido (seção 5.5): vale ou o motivo da recusa. */
export type AvaliacaoCupom =
  | {
      readonly tipo: 'valido';
      readonly cupomId: string;
      readonly codigo: string;
      readonly desconto: number;
      /** Copiado na linha de `usos_cupom` reservada (seção 4.15). */
      readonly umUsoPorCliente: boolean;
    }
  | { readonly tipo: 'invalido'; readonly mensagem: string };

/** Cupom recusado, com o motivo: serve à avaliação e à reserva (seções 11.28 e 11.29). */
export const recusa = (mensagem: string) =>
  ({ tipo: 'invalido', mensagem }) as const;

/** `AAAA-MM-DD` em `DD/MM/AAAA`, como o lojista e o cliente leem. */
function dataParaLeitura(data: string): string {
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}

/**
 * Seções 5.2 e 5.5: o desconto incide só sobre o subtotal e nunca passa dele. O percentual
 * arredonda para baixo ao centavo (E5-1 (a)).
 */
export function calcularDesconto(
  desconto: Cupom['desconto'],
  subtotal: number,
): number {
  if (desconto.tipo === 'percentual') {
    return Math.min(Math.floor((subtotal * desconto.valor) / 100), subtotal);
  }
  return Math.min(desconto.valor, subtotal);
}

/** Linha 4 da seção 11.28; também a recusa da reserva que não coube no limite (seção 11.29). */
export const MENSAGEM_CUPOM_ESGOTADO = 'Este cupom esgotou.';

/** Linha 6 da seção 11.28: um uso por cliente (seção 5.5). */
export const MENSAGEM_CUPOM_JA_USADO = 'Você já usou este cupom.';

/** Seção 5.6: o cliente vê exatamente o que mudou (texto da seção 11.29). */
export function mensagemDescontoMudou(
  codigo: string,
  desconto: { readonly esperado: number; readonly calculado: number },
): string {
  const [de, para] = [desconto.esperado, desconto.calculado].map(formatarReais);
  return `O desconto do cupom ${codigo} mudou de ${de} para ${para}.`;
}

/**
 * Motivo da recusa do cupom, ou `undefined` quando vale. Para no primeiro motivo, na ordem da
 * seção 11.28 do ARQUITETURA.md. `hoje` é a data civil de hoje no fuso da loja.
 */
function motivoDaRecusa(
  cupom: Cupom,
  usoDoCliente: boolean,
  subtotal: number,
  hoje: string,
): string | undefined {
  if (!cupom.ativo) return 'Este cupom não está disponível.';
  if (cupom.validoAte !== null && cupom.validoAte < hoje) {
    return `Este cupom venceu em ${dataParaLeitura(cupom.validoAte)}.`;
  }
  if (cupom.limiteUsos !== null && cupom.usosRealizados >= cupom.limiteUsos) {
    return MENSAGEM_CUPOM_ESGOTADO;
  }
  if (subtotal < cupom.subtotalMinimo) {
    return (
      `Este cupom vale para pedidos a partir de ${formatarReais(cupom.subtotalMinimo)}. ` +
      `Faltam ${formatarReais(cupom.subtotalMinimo - subtotal)}.`
    );
  }
  if (cupom.umUsoPorCliente && usoDoCliente) return MENSAGEM_CUPOM_JA_USADO;
  return undefined;
}

/**
 * O cupom vale para este subtotal neste instante (a validade conta o dia no fuso da loja)? Função
 * pura (RNF14). `usoDoCliente`: o WhatsApp do pedido já tem uso reservado neste cupom (`usos_cupom`);
 * só pesa com `umUsoPorCliente`, e conta também os usos de antes de a opção ser ligada (seção 4.15).
 */
export function avaliarCupom(
  cupom: Cupom | null,
  usoDoCliente: boolean,
  subtotal: number,
  instante: Date,
): AvaliacaoCupom {
  if (cupom === null) return recusa('Cupom não encontrado.');
  const hoje = dataCivilNoFuso(instante, FUSO_HORARIO_PADRAO);
  const motivo = motivoDaRecusa(cupom, usoDoCliente, subtotal, hoje);
  if (motivo !== undefined) return recusa(motivo);
  return {
    tipo: 'valido',
    cupomId: cupom.id,
    codigo: cupom.codigo,
    desconto: calcularDesconto(cupom.desconto, subtotal),
    umUsoPorCliente: cupom.umUsoPorCliente,
  };
}
