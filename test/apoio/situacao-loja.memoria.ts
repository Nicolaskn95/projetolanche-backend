import {
  tenantIdDe,
  type TenantId,
} from '../../src/compartilhado/tenant/tenant-id';
import type {
  ConsultaSituacaoLoja,
  DadosSituacaoLoja,
  LojaDaVarredura,
} from '../../src/modulos/lojas/aplicacao/portas/situacao-loja.porta';

/** Lojas em memória para a porta `ConsultaSituacaoLoja`, em ordem crescente de identificador. */
export class SituacaoLojaMemoria implements ConsultaSituacaoLoja {
  private readonly lojas = new Map<TenantId, DadosSituacaoLoja>();

  incluir(
    tenantId: string,
    criadoEm: Date,
    situacao: DadosSituacaoLoja['situacao'] = 'teste',
    bloqueadaPeloSuperAdmin = false,
  ): TenantId {
    const id = tenantIdDe(tenantId);
    this.lojas.set(id, { situacao, bloqueadaPeloSuperAdmin, criadoEm });
    return id;
  }

  obter(tenantId: TenantId): Promise<DadosSituacaoLoja | null> {
    return Promise.resolve(this.lojas.get(tenantId) ?? null);
  }

  gravarSituacao(
    tenantId: TenantId,
    lida: DadosSituacaoLoja['situacao'],
    nova: DadosSituacaoLoja['situacao'],
  ): Promise<boolean> {
    const atual = this.lojas.get(tenantId);
    if (atual?.situacao !== lida) return Promise.resolve(false);
    this.lojas.set(tenantId, { ...atual, situacao: nova });
    return Promise.resolve(true);
  }

  gravarBloqueioManual(
    tenantId: TenantId,
    bloqueada: boolean,
  ): Promise<boolean> {
    const atual = this.lojas.get(tenantId);
    if (atual === undefined) return Promise.resolve(false);
    this.lojas.set(tenantId, { ...atual, bloqueadaPeloSuperAdmin: bloqueada });
    return Promise.resolve(true);
  }

  listarParaVarredura(
    depoisDe: TenantId | null,
    limite: number,
  ): Promise<readonly LojaDaVarredura[]> {
    const pagina = [...this.lojas.entries()]
      .filter(([id]) => depoisDe === null || id > depoisDe)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .slice(0, limite)
      .map(([tenantId, { criadoEm }]) => ({ tenantId, criadoEm }));
    return Promise.resolve(pagina);
  }
}
