import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { FilaConexoesWhatsapp } from '../../src/modulos/whatsapp/aplicacao/portas/fila-conexoes-whatsapp.porta';

export type JobConexaoEnfileirado =
  | { readonly tipo: 'atualizar-conexao'; readonly tenantId: TenantId }
  | {
      readonly tipo: 'qr-code';
      readonly tenantId: TenantId;
      readonly codigoQr: string;
    };

/** Implementação em memória de `FilaConexoesWhatsapp` para testes de unidade. */
export class FilaConexoesWhatsappMemoria implements FilaConexoesWhatsapp {
  readonly jobs: JobConexaoEnfileirado[] = [];
  falhar: Error | null = null;

  enfileirarAtualizarConexao(tenantId: TenantId): Promise<void> {
    if (this.falhar !== null) return Promise.reject(this.falhar);
    this.jobs.push({ tipo: 'atualizar-conexao', tenantId });
    return Promise.resolve();
  }

  enfileirarQrCode(tenantId: TenantId, codigoQr: string): Promise<void> {
    if (this.falhar !== null) return Promise.reject(this.falhar);
    this.jobs.push({ tipo: 'qr-code', tenantId, codigoQr });
    return Promise.resolve();
  }
}
