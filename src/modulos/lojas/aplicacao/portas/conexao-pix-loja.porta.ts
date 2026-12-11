import type { ProvedorPix } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ConexaoPix } from '../../dominio/conexao-pix';

/** Credenciais renovadas, já cifradas, que trocam as da conexão (a conta é a mesma). */
export type CredenciaisCifradasNovas = Pick<
  ConexaoPix,
  'tokenAcessoCifrado' | 'tokenRenovacaoCifrado' | 'expiraEm'
>;

/**
 * Porta oferecida pelo módulo lojas ao módulo pagamentos (ARQUITETURA-BACKEND.md, seção 2.7): a
 * conexão com o provedor PIX gravada em `lojas.provedorPix`. O módulo lojas continua o único dono
 * da coleção.
 */
export interface ConexaoPixLoja {
  /** `null` sem conexão (ou sem a loja). */
  obter(tenantId: TenantId): Promise<ConexaoPix | null>;
  /** Substitui a conexão anterior, se houver. */
  salvar(tenantId: TenantId, conexao: ConexaoPix): Promise<void>;
  /** Sem conexão, não muda nada. */
  marcarCredenciaisRecusadas(tenantId: TenantId, instante: Date): Promise<void>;
  /**
   * Troca as credenciais só se o token de renovação gravado ainda é o lido por quem renovou.
   * Devolve `false` quando outra renovação chegou antes.
   */
  trocarCredenciais(
    tenantId: TenantId,
    tokenRenovacaoAnteriorCifrado: string,
    novas: CredenciaisCifradasNovas,
  ): Promise<boolean>;
  /**
   * Dentro da unidade de trabalho do pedido PIX: soma 1 em `provedorPix.pedidosGravados` só se a
   * loja ainda está conectada com a conta `idConta` desse `provedor` (S5-2). A escrita no documento da loja serializa a
   * criação com a desconexão (seção 11.15, "Corrida com a criação do pedido PIX"). `false`: a loja
   * desconectou ou trocou de conta.
   */
  reservarParaPedido(
    tenantId: TenantId,
    provedor: ProvedorPix,
    idConta: string,
  ): Promise<boolean>;
  /**
   * Dentro da unidade de trabalho da desconexão: grava `provedorPix` `null`, apagando as
   * credenciais cifradas (E3-6 (b)). Escreve o mesmo documento que `reservarParaPedido`, o que
   * serializa as duas operações (seção 11.15, "Corrida com a criação do pedido PIX").
   */
  remover(tenantId: TenantId): Promise<void>;
}

export const CONEXAO_PIX_LOJA = Symbol('CONEXAO_PIX_LOJA');
