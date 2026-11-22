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
}

export const CONEXAO_PIX_LOJA = Symbol('CONEXAO_PIX_LOJA');
