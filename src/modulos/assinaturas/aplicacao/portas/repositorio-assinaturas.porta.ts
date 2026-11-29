import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { Assinatura } from '../../dominio/assinatura';
import type { AssinaturaConsultada } from './cobranca-assinatura.porta';

/** O que se grava ao assinar um plano (seção 11.36, passo 6). */
export interface PlanoAssinado {
  readonly planoId: string;
  /** Cópia do valor do plano no instante da assinatura (E6-5 (a)). */
  readonly valorMensal: number;
  readonly idMercadoPago: string;
}

/**
 * Porta exportada pelo módulo assinaturas ao módulo autenticacao: o cadastro grava a assinatura em
 * teste dentro da transação que cria a loja e o usuário (RF32; seção 2.10 do back-end).
 */
export interface AssinaturasParaCadastro {
  /**
   * Grava a assinatura em teste da loja se ela ainda não tem uma; devolve `true` se criou. Rodar
   * de novo, ou duas vezes ao mesmo tempo, não cria uma segunda (RNF10).
   */
  criarEmTeste(tenantId: TenantId, lojaCriadaEm: Date): Promise<boolean>;
}

/** Troca do aviso de vencimento enviado (E6-8 (a), seção 11.37, passo 3). */
export interface TrocaAviso {
  /** O vencimento lido: a troca só vale se ele ainda é o gravado. */
  readonly vencimentoEm: Date;
  /** O `avisoVencimentoEm` lido: a troca só vale se ele ainda é o gravado. */
  readonly de: Date | null;
  readonly para: Date | null;
}

/** Assinaturas das lojas (coleção `assinaturas`, seção 4.14): uma por `tenantId`. */
export interface RepositorioAssinaturas extends AssinaturasParaCadastro {
  /** A assinatura da loja; a em teste, se a loja ainda não tinha (loja anterior à etapa 6). */
  obterOuCriar(tenantId: TenantId, lojaCriadaEm: Date): Promise<Assinatura>;
  /**
   * As assinaturas gravadas das lojas, numa consulta só; a loja sem assinatura não aparece. Só para
   * a lista do Super Admin (seção 4.14).
   */
  listarPorLojas(tenantIds: readonly TenantId[]): Promise<Assinatura[]>;
  /**
   * Grava o plano assinado, `aguardando_autorizacao` e sem próxima cobrança, só se o
   * `idMercadoPago` ainda é o `idMercadoPagoLido`; `false` se outra gravação veio antes.
   */
  gravarPlanoAssinado(
    tenantId: TenantId,
    idMercadoPagoLido: string | null,
    plano: PlanoAssinado,
  ): Promise<boolean>;
  /**
   * Sem `tenantId`, só para o job do webhook (seção 4.14): a assinatura com este identificador no
   * Mercado Pago; `null` se nenhuma (por exemplo, uma já substituída).
   */
  obterPorIdMercadoPago(idMercadoPago: string): Promise<Assinatura | null>;
  /**
   * Grava a situação e a próxima cobrança lidas no Mercado Pago, só se a assinatura da loja ainda é
   * a `idMercadoPago` (a notificação de uma assinatura antiga não muda a atual).
   */
  gravarSituacaoMercadoPago(
    tenantId: TenantId,
    idMercadoPago: string,
    lida: Pick<AssinaturaConsultada, 'situacao' | 'proximaCobrancaEm'>,
  ): Promise<void>;
  /** Avança o vencimento da loja com `$max`: nunca volta, e repetir dá o mesmo valor (RNF10). */
  avancarVencimento(tenantId: TenantId, vencimentoEm: Date): Promise<void>;
  /**
   * Grava `avisoVencimentoEm = para` só se o vencimento e o aviso gravados ainda são os lidos;
   * `false` se outra gravação veio antes (um e-mail por vencimento, RNF10).
   */
  trocarAviso(tenantId: TenantId, troca: TrocaAviso): Promise<boolean>;
  /**
   * Sem `tenantId`, só para a varredura (seção 4.14): grava `vencimentoEm = fimTeste` e
   * `avisoVencimentoEm = null` nos documentos gravados antes da segunda versão, sem `vencimentoEm`.
   */
  completarVencimentos(): Promise<void>;
  /**
   * Sem `tenantId`, só para a varredura (seção 11.37, passo 3): até `limite` lojas, em ordem
   * crescente, depois de `depoisDe` (`null` = do começo), cuja assinatura vence até `agora` ou cujo
   * teste terminou entre `fimTesteDesde` e `agora`.
   */
  listarParaReavaliar(
    agora: Date,
    fimTesteDesde: Date,
    depoisDe: TenantId | null,
    limite: number,
  ): Promise<readonly TenantId[]>;
}

export const REPOSITORIO_ASSINATURAS = Symbol('REPOSITORIO_ASSINATURAS');
export const ASSINATURAS_PARA_CADASTRO = Symbol('ASSINATURAS_PARA_CADASTRO');
