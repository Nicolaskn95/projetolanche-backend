import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { AssinaturaConsultada } from '../../src/modulos/assinaturas/aplicacao/portas/cobranca-assinatura.porta';
import type {
  PlanoAssinado,
  RepositorioAssinaturas,
} from '../../src/modulos/assinaturas/aplicacao/portas/repositorio-assinaturas.porta';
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

  gravarPlanoAssinado(
    tenantId: TenantId,
    idMercadoPagoLido: string | null,
    plano: PlanoAssinado,
  ): Promise<boolean> {
    const atual = this.da(tenantId);
    if (atual?.idMercadoPago !== idMercadoPagoLido) {
      return Promise.resolve(false);
    }
    this.trocar(tenantId, {
      ...plano,
      situacao: 'aguardando_autorizacao',
      proximaCobrancaEm: null,
    });
    return Promise.resolve(true);
  }

  obterPorIdMercadoPago(idMercadoPago: string): Promise<Assinatura | null> {
    return Promise.resolve(
      this.assinaturas.find((a) => a.idMercadoPago === idMercadoPago) ?? null,
    );
  }

  gravarSituacaoMercadoPago(
    tenantId: TenantId,
    idMercadoPago: string,
    lida: Pick<AssinaturaConsultada, 'situacao' | 'proximaCobrancaEm'>,
  ): Promise<void> {
    if (this.da(tenantId)?.idMercadoPago === idMercadoPago) {
      this.trocar(tenantId, {
        situacao: lida.situacao,
        proximaCobrancaEm: lida.proximaCobrancaEm,
      });
    }
    return Promise.resolve();
  }

  avancarVencimento(tenantId: TenantId, vencimentoEm: Date): Promise<void> {
    const atual = this.da(tenantId);
    if (atual !== undefined && vencimentoEm > atual.vencimentoEm) {
      this.trocar(tenantId, { vencimentoEm });
    }
    return Promise.resolve();
  }

  private da(tenantId: TenantId): Assinatura | undefined {
    return this.assinaturas.find((a) => a.tenantId === tenantId);
  }

  private trocar(tenantId: TenantId, mudancas: Partial<Assinatura>): void {
    this.assinaturas = this.assinaturas.map((a) =>
      a.tenantId === tenantId ? { ...a, ...mudancas } : a,
    );
  }
}
