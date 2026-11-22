import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { ProvedorPix } from '../../src/contratos';
import type {
  PagamentoDaNotificacao,
  RepositorioPagamentos,
} from '../../src/modulos/pagamentos/aplicacao/portas/repositorio-pagamentos.porta';
import {
  datasDaSituacao,
  type CampoDaData,
  type MudancaDeSituacao,
} from '../../src/modulos/pagamentos/dominio/mudanca-situacao';
import {
  SITUACAO_INICIAL_PAGAMENTO,
  SITUACOES_DE_ESTORNO,
  type PagamentoPix,
  type PagamentoPixNovo,
} from '../../src/modulos/pagamentos/dominio/pagamento-pix';
import { proximoId } from './ids';

/** Pagamentos em memória, separados por loja como o filtro `tenantId` do MongoDB. */
/** O pagamento com a loja dona e as datas que o banco guarda por situação (seção 4.11). */
type PagamentoGravado = PagamentoPix & {
  readonly tenantId: TenantId;
} & Partial<Record<CampoDaData, Date>>;

export class RepositorioPagamentosMemoria implements RepositorioPagamentos {
  pagamentos: PagamentoGravado[] = [];

  /** Chamado antes de cada gravação; o teste o usa para ver se ela ocorre dentro da transação. */
  aoGravar: () => void = () => undefined;

  inserir(tenantId: TenantId, pagamento: PagamentoPixNovo): Promise<void> {
    this.aoGravar();
    this.pagamentos.push({
      ...pagamento,
      id: proximoId(),
      situacao: SITUACAO_INICIAL_PAGAMENTO,
      tenantId,
    });
    return Promise.resolve();
  }

  buscarPorPedido(
    tenantId: TenantId,
    pedidoId: string,
  ): Promise<PagamentoPix | null> {
    const achado = this.pagamentos.find(
      (p) => p.tenantId === tenantId && p.pedidoId === pedidoId,
    );
    if (achado === undefined) return Promise.resolve(null);
    const { tenantId: _tenantId, ...pagamento } = achado;
    return Promise.resolve(pagamento);
  }

  buscarPorId(
    tenantId: TenantId,
    pagamentoId: string,
  ): Promise<PagamentoPix | null> {
    const achado = this.pagamentos.find(
      (p) => p.tenantId === tenantId && p.id === pagamentoId,
    );
    if (achado === undefined) return Promise.resolve(null);
    const { tenantId: _tenantId, ...pagamento } = achado;
    return Promise.resolve(pagamento);
  }

  /** Como a consulta do MongoDB: estorno pedido desde `instante`, o mais recente primeiro. */
  listarEstornosDesde(
    tenantId: TenantId,
    instante: Date,
  ): Promise<PagamentoPix[]> {
    return Promise.resolve(
      this.pagamentos
        .filter(
          (p) =>
            p.tenantId === tenantId &&
            SITUACOES_DE_ESTORNO.includes(p.situacao) &&
            p.estornoSolicitadoEm !== undefined &&
            p.estornoSolicitadoEm >= instante,
        )
        .sort(
          (a, b) =>
            (b.estornoSolicitadoEm?.getTime() ?? 0) -
            (a.estornoSolicitadoEm?.getTime() ?? 0),
        )
        .map(({ tenantId: _tenantId, ...pagamento }) => pagamento),
    );
  }

  contarPendentes(tenantId: TenantId): Promise<number> {
    return Promise.resolve(
      this.pagamentos.filter(
        (p) => p.tenantId === tenantId && p.situacao === 'pendente',
      ).length,
    );
  }

  listarParaVarredura(vencidoAte: Date): Promise<PagamentoDaNotificacao[]> {
    return Promise.resolve(
      this.pagamentos.filter(
        (p) =>
          (p.situacao === 'pendente' && p.expiraEm < vencidoAte) ||
          p.situacao === 'estorno_pendente',
      ),
    );
  }

  buscarPorIdExternoDaNotificacao(
    provedor: ProvedorPix,
    idExterno: string,
  ): Promise<PagamentoDaNotificacao | null> {
    const achado = this.pagamentos.find(
      (p) => p.provedor === provedor && p.idExterno === idExterno,
    );
    return Promise.resolve(achado ?? null);
  }

  /** Atualização condicional, como o filtro `{ _id, tenantId, situacao }` do MongoDB. */
  mudarSituacao(
    tenantId: TenantId,
    pagamentoId: string,
    { de, para, em }: MudancaDeSituacao,
  ): Promise<boolean> {
    this.aoGravar();
    const indice = this.pagamentos.findIndex(
      (p) =>
        p.tenantId === tenantId && p.id === pagamentoId && p.situacao === de,
    );
    if (indice >= 0) {
      this.pagamentos[indice] = {
        ...this.pagamentos[indice],
        situacao: para,
        ...datasDaSituacao(para, em),
      };
    }
    return Promise.resolve(indice >= 0);
  }
}
