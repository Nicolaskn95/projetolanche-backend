import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type {
  ConsultaSituacaoLoja,
  DadosSituacaoLoja,
  LojaDaVarredura,
} from '../../src/modulos/lojas/aplicacao/portas/situacao-loja.porta';
import type { LojasParaAdministracaoMemoria } from './lojas-para-administracao.memoria';

/**
 * A porta `ConsultaSituacaoLoja` sobre as mesmas lojas em memória de `LojasParaAdministracao`:
 * o que se grava por uma porta é o que a outra lê, como na coleção `lojas`.
 */
export class SituacaoLojaSobreLojasAdminMemoria implements ConsultaSituacaoLoja {
  constructor(private readonly base: LojasParaAdministracaoMemoria) {}

  private indiceDe(tenantId: TenantId): number {
    return this.base.lojas.findIndex((l) => l.tenantId === tenantId);
  }

  obter(tenantId: TenantId): Promise<DadosSituacaoLoja | null> {
    const loja = this.base.lojas[this.indiceDe(tenantId)] as
      (typeof this.base.lojas)[number] | undefined;
    return Promise.resolve(loja ?? null);
  }

  gravarSituacao(
    tenantId: TenantId,
    lida: DadosSituacaoLoja['situacao'],
    nova: DadosSituacaoLoja['situacao'],
  ): Promise<boolean> {
    const i = this.indiceDe(tenantId);
    if (this.base.lojas[i].situacao !== lida) return Promise.resolve(false);
    this.base.lojas[i] = { ...this.base.lojas[i], situacao: nova };
    return Promise.resolve(true);
  }

  gravarBloqueioManual(
    tenantId: TenantId,
    bloqueada: boolean,
  ): Promise<boolean> {
    const i = this.indiceDe(tenantId);
    if (i < 0) return Promise.resolve(false);
    this.base.lojas[i] = {
      ...this.base.lojas[i],
      bloqueadaPeloSuperAdmin: bloqueada,
    };
    return Promise.resolve(true);
  }

  listarParaVarredura(): Promise<readonly LojaDaVarredura[]> {
    return Promise.resolve([]);
  }
}
