import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { ProvedorPix } from '../../src/contratos';
import type { AgendadorPix } from '../../src/modulos/pedidos/aplicacao/portas/agendador-pix.porta';

/** Guarda as expirações agendadas, sem Redis. */
export class AgendadorPixMemoria implements AgendadorPix {
  readonly expiracoes: {
    tenantId: TenantId;
    pagamentoId: string;
    expiraEm: Date;
    numeroPedido: number;
  }[] = [];

  readonly estornos: {
    tenantId: TenantId;
    pagamentoId: string;
    numeroPedido: number;
  }[] = [];

  readonly reconsultas: {
    tenantId: TenantId;
    provedor: ProvedorPix;
    idExterno: string;
    pagamentoId: string;
    numeroPedido: number;
  }[] = [];

  /** Chamado a cada agendamento; o teste o usa para ver se ele ocorre fora da transação. */
  aoAgendar: () => void = () => undefined;

  agendarExpiracao(
    tenantId: TenantId,
    pagamentoId: string,
    expiraEm: Date,
    numeroPedido: number,
  ): Promise<void> {
    this.aoAgendar();
    this.expiracoes.push({ tenantId, pagamentoId, expiraEm, numeroPedido });
    return Promise.resolve();
  }

  agendarEstorno(
    tenantId: TenantId,
    pagamentoId: string,
    numeroPedido: number,
  ): Promise<void> {
    this.aoAgendar();
    this.estornos.push({ tenantId, pagamentoId, numeroPedido });
    return Promise.resolve();
  }

  agendarReconsulta(
    tenantId: TenantId,
    provedor: ProvedorPix,
    idExterno: string,
    pagamentoId: string,
    numeroPedido: number,
  ): Promise<void> {
    this.aoAgendar();
    this.reconsultas.push({
      tenantId,
      provedor,
      idExterno,
      pagamentoId,
      numeroPedido,
    });
    return Promise.resolve();
  }
}
