import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { SituacaoLoja } from '../../dominio/loja';

/** O que o módulo assinaturas precisa saber da loja para dizer em que pé ela está (RF15, RF32). */
export interface DadosSituacaoLoja {
  readonly situacao: SituacaoLoja;
  /** Bloqueio manual do Super Admin, à parte da falta de pagamento (RF14). */
  readonly bloqueadaPeloSuperAdmin: boolean;
  readonly criadoEm: Date;
}

/** A loja que a varredura confere: só o que ela precisa para criar a assinatura que falta. */
export interface LojaDaVarredura {
  readonly tenantId: TenantId;
  readonly criadoEm: Date;
}

/**
 * Porta oferecida pelo módulo lojas ao módulo assinaturas (ARQUITETURA-BACKEND.md, seção 2.10).
 * O módulo lojas continua o único dono da coleção; `lojas.situacao` só muda por `gravarSituacao`,
 * chamado por `ReavaliarSituacaoLoja` (seção 11.37, B48).
 */
export interface ConsultaSituacaoLoja {
  /** `null` se a loja não existe. */
  obter(tenantId: TenantId): Promise<DadosSituacaoLoja | null>;
  /**
   * Grava a `nova` situação só se a gravada ainda é a `lida`; `false` se outra reavaliação gravou
   * antes (seção 11.37, passo 2).
   */
  gravarSituacao(
    tenantId: TenantId,
    lida: SituacaoLoja,
    nova: SituacaoLoja,
  ): Promise<boolean>;
  /**
   * Grava o bloqueio do Super Admin (RF14, E6-1 (a)), sem olhar a situação; repetir o mesmo valor
   * não muda nada. `false` se a loja não existe.
   */
  gravarBloqueioManual(
    tenantId: TenantId,
    bloqueada: boolean,
  ): Promise<boolean>;
  /**
   * Sem `tenantId`, só para a varredura (seção 4.14): até `limite` lojas, em ordem crescente de
   * identificador, a partir da seguinte a `depoisDe` (`null` = do começo).
   */
  listarParaVarredura(
    depoisDe: TenantId | null,
    limite: number,
  ): Promise<readonly LojaDaVarredura[]>;
}

export const SITUACAO_LOJA = Symbol('SITUACAO_LOJA');
