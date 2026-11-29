import type { Centavos, SituacaoAssinatura } from '../../../../contratos';

/** O Mercado Pago não respondeu, falhou (5xx) ou devolveu algo fora do formato (seção 11.36). */
export class CobrancaAssinaturaIndisponivel extends Error {
  override readonly name = 'CobrancaAssinaturaIndisponivel';
  override readonly message =
    'Cobrança da assinatura indisponível no Mercado Pago.';
}

export interface NovaAssinaturaMensal {
  /** O `tenantId` da loja. */
  readonly referencia: string;
  /** "Mensalidade <nome do plano>". */
  readonly descricao: string;
  readonly valorMensal: Centavos;
  /** O pagador é o próprio lojista. Dado pessoal: nunca em log (RNF13). */
  readonly emailPagador: string;
  /** `null` = a primeira cobrança é na hora (E6-4 (a)). */
  readonly inicioCobranca: Date | null;
  readonly urlRetorno: string;
}

export interface AssinaturaCriada {
  readonly idExterno: string;
  readonly urlPagamento: string;
}

/** Situação no Mercado Pago, já sem `sem_assinatura` (que só existe do lado de cá). */
export type SituacaoNoMercadoPago = Exclude<
  SituacaoAssinatura,
  'sem_assinatura'
>;

export interface AssinaturaConsultada {
  readonly situacao: SituacaoNoMercadoPago;
  readonly proximaCobrancaEm: Date | null;
  readonly referencia: string | null;
}

export type SituacaoCobranca = 'aprovada' | 'recusada' | 'pendente' | 'outra';

export interface CobrancaConsultada {
  readonly idAssinatura: string;
  readonly situacao: SituacaoCobranca;
  readonly valor: Centavos;
  readonly cobradaEm: Date;
}

export interface RequisicaoNotificacaoAssinatura {
  readonly cabecalhos: Record<string, string | string[] | undefined>;
  readonly consulta: Record<string, unknown>;
}

export type TipoNotificacaoAssinatura = 'assinatura' | 'cobranca';

export interface NotificacaoAssinatura {
  readonly tipo: TipoNotificacaoAssinatura;
  readonly idExterno: string;
}

export type NotificacaoAssinaturaValidada =
  | NotificacaoAssinatura
  | { readonly tipo: 'ignorar' }
  | { readonly tipo: 'invalida' };

/**
 * Cobrança recorrente da mensalidade do SaaS, na conta do dono da plataforma (RF32; RNF05 (b)),
 * separada do `ProvedorPix` dos pedidos (seção 11.36). Toda falha de comunicação é
 * `CobrancaAssinaturaIndisponivel`.
 */
export interface CobrancaAssinatura {
  criarAssinatura(nova: NovaAssinaturaMensal): Promise<AssinaturaCriada>;
  consultarAssinatura(idExterno: string): Promise<AssinaturaConsultada>;
  consultarCobranca(idCobranca: string): Promise<CobrancaConsultada>;
  /** Já cancelada também é sucesso. */
  cancelarAssinatura(idExterno: string): Promise<void>;
  /** Confere a assinatura digital antes de tudo (RNF08). */
  validarNotificacao(
    requisicao: RequisicaoNotificacaoAssinatura,
  ): NotificacaoAssinaturaValidada;
}

export const COBRANCA_ASSINATURA = Symbol('COBRANCA_ASSINATURA');
