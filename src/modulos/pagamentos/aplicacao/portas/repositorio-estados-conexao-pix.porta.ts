import type { ProvedorPix } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/**
 * Estados de uso único do OAuth com o provedor PIX (ARQUITETURA-BANCO.md, 4.15). Guardam só o
 * SHA-256 do estado (RNF08).
 */
export interface RepositorioEstadosConexaoPix {
  /** `provedor`: o da configuração da plataforma quando a conexão começou (seção 12.13, S5-1). */
  criar(
    tenantId: TenantId,
    estado: string,
    provedor: ProvedorPix,
    expiraEm: Date,
  ): Promise<void>;
  /**
   * Apaga e confere numa operação só: o estado dessa loja que ainda valia em `agora`, com o
   * provedor gravado (`undefined` no estado de antes de haver mais de um provedor). Qualquer outro
   * caso (outra loja, vencido, já usado, inventado) é `null`.
   */
  consumir(
    tenantId: TenantId,
    estado: string,
    agora: Date,
  ): Promise<EstadoConsumido | null>;
}

export interface EstadoConsumido {
  readonly provedor: ProvedorPix | undefined;
}

export const REPOSITORIO_ESTADOS_CONEXAO_PIX = Symbol(
  'REPOSITORIO_ESTADOS_CONEXAO_PIX',
);
