import type { PosicaoCursor } from '../../../../compartilhado/paginacao/cursor';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { SituacaoLoja } from '../../dominio/loja';

/** A loja como o Super Admin a vê na lista (RF14). */
export interface LojaParaAdministracao {
  readonly tenantId: TenantId;
  readonly nome: string;
  readonly slug: string;
  readonly criadoEm: Date;
  readonly situacao: SituacaoLoja;
  readonly bloqueadaPeloSuperAdmin: boolean;
}

/**
 * Porta oferecida pelo módulo lojas ao módulo administracao (ARQUITETURA-BACKEND.md, seção 2.10).
 * Consulta sem `tenantId`, só do Super Admin (ARQUITETURA-BANCO.md, seção 4.2).
 */
export interface LojasParaAdministracao {
  /**
   * Até `limite` lojas, da criada mais recentemente para a mais antiga (`criadoEm` e `_id`
   * decrescentes), só as que vêm depois da posição (`null` = primeira página).
   */
  listarPagina(
    depoisDe: PosicaoCursor | null,
    limite: number,
  ): Promise<readonly LojaParaAdministracao[]>;
  /** Uma loja pelo `tenantId`; `null` se não existe (B51). */
  obter(tenantId: TenantId): Promise<LojaParaAdministracao | null>;
  /** Quantas lojas há em cada situação, contadas na hora, com as quatro chaves sempre presentes (B53, RF34). */
  contarPorSituacao(): Promise<Record<SituacaoLoja, number>>;
  /** O `tenantId` de cada loja na situação pedida (B53, RF34). */
  listarIdsPorSituacao(situacao: SituacaoLoja): Promise<readonly TenantId[]>;
}

export const LOJAS_PARA_ADMINISTRACAO = Symbol('LOJAS_PARA_ADMINISTRACAO');
