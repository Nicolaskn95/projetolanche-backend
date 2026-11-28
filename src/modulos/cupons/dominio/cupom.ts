import { FUSO_HORARIO_PADRAO } from '../../../contratos';
import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';
import { fabricaErroDeCampo } from '../../../compartilhado/erros/erro-de-campo';
import { formatarReais } from '../../../compartilhado/formatacao/reais';
import { dataCivilNoFuso } from '../../../compartilhado/tempo/data-civil';

/**
 * Cupom de desconto da loja (ARQUITETURA-BANCO.md, seção 4.12; RF27 e seção 5.5). Só `valor_fixo`:
 * o `percentual` é PENDENTE DA DÚVIDA E5-1.
 */
export interface Cupom {
  readonly id: string;
  /** Sempre normalizado: maiúsculas e sem espaços nas pontas. */
  readonly codigo: string;
  readonly desconto: { readonly tipo: 'valor_fixo'; readonly valor: number };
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
    }
  | { readonly tipo: 'invalido'; readonly mensagem: string };

const recusa = (mensagem: string): AvaliacaoCupom => ({
  tipo: 'invalido',
  mensagem,
});

/** `AAAA-MM-DD` em `DD/MM/AAAA`, como o lojista e o cliente leem. */
function dataParaLeitura(data: string): string {
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** Seção 5.2: o desconto nunca passa do subtotal. */
export function calcularDesconto(
  desconto: Cupom['desconto'],
  subtotal: number,
): number {
  return Math.min(desconto.valor, subtotal);
}

/**
 * Motivo da recusa do cupom, ou `undefined` quando vale. Para no primeiro motivo, na ordem da
 * seção 11.28 do ARQUITETURA.md (a linha 6, "já usou", entra com a reserva do uso, B40).
 * `hoje` é a data civil de hoje no fuso da loja.
 */
function motivoDaRecusa(
  cupom: Cupom,
  subtotal: number,
  hoje: string,
): string | undefined {
  if (!cupom.ativo) return 'Este cupom não está disponível.';
  if (cupom.validoAte !== null && cupom.validoAte < hoje) {
    return `Este cupom venceu em ${dataParaLeitura(cupom.validoAte)}.`;
  }
  if (cupom.limiteUsos !== null && cupom.usosRealizados >= cupom.limiteUsos) {
    return 'Este cupom esgotou.';
  }
  if (subtotal < cupom.subtotalMinimo) {
    return (
      `Este cupom vale para pedidos a partir de ${formatarReais(cupom.subtotalMinimo)}. ` +
      `Faltam ${formatarReais(cupom.subtotalMinimo - subtotal)}.`
    );
  }
  return undefined;
}

/** O cupom vale para este subtotal neste instante (a validade conta o dia no fuso da loja)? Função pura (RNF14). */
export function avaliarCupom(
  cupom: Cupom | null,
  subtotal: number,
  instante: Date,
): AvaliacaoCupom {
  if (cupom === null) return recusa('Cupom não encontrado.');
  const hoje = dataCivilNoFuso(instante, FUSO_HORARIO_PADRAO);
  const motivo = motivoDaRecusa(cupom, subtotal, hoje);
  if (motivo !== undefined) return recusa(motivo);
  return {
    tipo: 'valido',
    cupomId: cupom.id,
    codigo: cupom.codigo,
    desconto: calcularDesconto(cupom.desconto, subtotal),
  };
}
