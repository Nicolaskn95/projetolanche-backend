import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { RepositorioAssinaturas } from '../../src/modulos/assinaturas/aplicacao/portas/repositorio-assinaturas.porta';
import {
  assinaturaEmTeste,
  type Assinatura,
} from '../../src/modulos/assinaturas/dominio/assinatura';

/** Repositório de assinaturas em memória: uma por loja, como o índice único do MongoDB. */
export class RepositorioAssinaturasMemoria implements RepositorioAssinaturas {
  assinaturas: Assinatura[] = [];

  /** Chamado antes de cada gravação; o teste o usa para ver se ela ocorre dentro da transação. */
  aoGravar: () => void = () => undefined;

  /** Quantas vezes `listarPorLojas` foi chamado. */
  consultasPorLojas = 0;

  criarEmTeste(tenantId: TenantId, lojaCriadaEm: Date): Promise<boolean> {
    this.aoGravar();
    if (this.assinaturas.some((a) => a.tenantId === tenantId)) {
      return Promise.resolve(false);
    }
    this.assinaturas.push(assinaturaEmTeste(tenantId, lojaCriadaEm));
    return Promise.resolve(true);
  }

  async obterOuCriar(
    tenantId: TenantId,
    lojaCriadaEm: Date,
  ): Promise<Assinatura> {
    await this.criarEmTeste(tenantId, lojaCriadaEm);
    return this.assinaturas.find((a) => a.tenantId === tenantId)!;
  }

  listarPorLojas(tenantIds: readonly TenantId[]): Promise<Assinatura[]> {
    this.consultasPorLojas += 1;
    return Promise.resolve(
      this.assinaturas.filter((a) => tenantIds.includes(a.tenantId)),
    );
  }
}
