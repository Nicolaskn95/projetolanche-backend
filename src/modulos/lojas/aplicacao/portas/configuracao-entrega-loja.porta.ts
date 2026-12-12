import type {
  Coordenadas,
  FaixaDistancia,
  ModoEntrega,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/** A configuração da entrega gravada na loja (RF11): o que `lojas` guarda e `entregas` usa. */
export interface ConfiguracaoEntregaGravada {
  readonly modoEntrega: ModoEntrega;
  readonly pontoLoja: Coordenadas | null;
  readonly faixas: readonly FaixaDistancia[];
}

/**
 * Porta oferecida pelo módulo lojas ao módulo entregas (como a `ConexaoWhatsappLoja` ao whatsapp):
 * `lojas` continua o único dono do documento. Toda operação é da loja do `tenantId`; `null` só se
 * ela não existe. Documento antigo é lido como `bairro`, sem ponto e sem faixas.
 */
export interface ConfiguracaoEntregaLoja {
  obter(tenantId: TenantId): Promise<ConfiguracaoEntregaGravada | null>;
  /** Substitui a lista inteira e devolve a configuração gravada. */
  gravarFaixas(
    tenantId: TenantId,
    faixas: readonly FaixaDistancia[],
  ): Promise<ConfiguracaoEntregaGravada | null>;
  /** Só troca o modo: zonas, faixas e ponto ficam como estão (p14). */
  gravarModo(
    tenantId: TenantId,
    modoEntrega: ModoEntrega,
  ): Promise<ConfiguracaoEntregaGravada | null>;
}

export const CONFIGURACAO_ENTREGA_LOJA = Symbol('CONFIGURACAO_ENTREGA_LOJA');
