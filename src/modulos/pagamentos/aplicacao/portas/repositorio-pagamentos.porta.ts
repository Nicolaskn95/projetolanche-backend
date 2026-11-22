import type { ProvedorPix } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { MudancaDeSituacao } from '../../dominio/mudanca-situacao';
import type {
  PagamentoPix,
  PagamentoPixNovo,
} from '../../dominio/pagamento-pix';

/** O pagamento achado pela notificação do provedor, com a loja dona dele (seção 11.17, passo 1). */
export interface PagamentoDaNotificacao extends PagamentoPix {
  readonly tenantId: TenantId;
}

/** Coleção `pagamentos` (ARQUITETURA-BANCO.md, seção 4.11); toda operação exige o `tenantId`. */
export interface RepositorioPagamentos {
  /** Grava o pagamento na situação inicial, `pendente`. */
  inserir(tenantId: TenantId, pagamento: PagamentoPixNovo): Promise<void>;
  /** `null` se o pedido não tem pagamento nessa loja. */
  buscarPorPedido(
    tenantId: TenantId,
    pedidoId: string,
  ): Promise<PagamentoPix | null>;
  /**
   * Única consulta sem `tenantId` da notificação (seção 4.11 do banco): o webhook só traz o
   * identificador do provedor, e a loja sai do próprio pagamento. `null` se não existe.
   */
  buscarPorIdExternoDaNotificacao(
    provedor: ProvedorPix,
    idExterno: string,
  ): Promise<PagamentoDaNotificacao | null>;
  /**
   * Os pagamentos da loja em estorno (`estorno_pendente`, `estornado` ou `estorno_falhou`) com o
   * estorno pedido desde `instante`, o mais recente primeiro (lista "Estornos de hoje", seção 11.19);
   * pelo índice `{ tenantId, situacao, estornoSolicitadoEm }` (seção 4.11 do banco).
   */
  listarEstornosDesde(
    tenantId: TenantId,
    instante: Date,
  ): Promise<PagamentoPix[]>;
  /**
   * Quantos pagamentos `pendente` a loja tem (desconexão, E3-6 (b)); pelo índice
   * `{ tenantId, situacao, estornoSolicitadoEm }` (seção 4.11 do banco).
   */
  contarPendentes(tenantId: TenantId): Promise<number>;
  /** `null` se o pagamento não existe nessa loja (job de expiração, seção 11.18). */
  buscarPorId(
    tenantId: TenantId,
    pagamentoId: string,
  ): Promise<PagamentoPix | null>;
  /**
   * Única consulta sem `tenantId` da varredura (seção 4.11 do banco): os `pendente` com
   * `expiraEm` antes de `vencidoAte` e todos os `estorno_pendente`; cada um traz a loja dona.
   */
  listarParaVarredura(vencidoAte: Date): Promise<PagamentoDaNotificacao[]>;
  /**
   * Atualização condicional `{ _id, tenantId, situacao: de }` (seção 4.11 do banco). `false`:
   * alguém mudou o pagamento depois da leitura (ou ele é de outra loja, RNF14).
   */
  mudarSituacao(
    tenantId: TenantId,
    pagamentoId: string,
    mudanca: MudancaDeSituacao,
  ): Promise<boolean>;
}

export const REPOSITORIO_PAGAMENTOS = Symbol('REPOSITORIO_PAGAMENTOS');
