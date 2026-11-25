import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type {
  NovaSituacaoWhatsapp,
  WhatsappLoja,
} from '../../dominio/whatsapp-loja';

/**
 * Porta oferecida pelo módulo lojas ao módulo whatsapp (ARQUITETURA-BACKEND.md, seção 2.8): a
 * conexão gravada em `lojas.whatsapp`. O módulo lojas continua o único dono da coleção. Só
 * `buscarPorTokenWebhook` e `listarParaVarredura` leem sem `tenantId` (seção 4.2 do banco).
 */
export interface ConexaoWhatsappLoja {
  /** Sem os campos novos, devolve o padrão; `null` só se a loja não existe. */
  obter(tenantId: TenantId): Promise<WhatsappLoja | null>;
  /** Só a loja cujo hash é este; webhook da Evolution API (RNF08). */
  buscarPorTokenWebhook(
    hash: string,
  ): Promise<{ tenantId: TenantId; instancia: string | null } | null>;
  /** Substitui o hash anterior: o token antigo deixa de valer. */
  gravarToken(tenantId: TenantId, hash: string): Promise<void>;
  /** `null` = a instância não existe mais. */
  gravarInstancia(tenantId: TenantId, instancia: string | null): Promise<void>;
  /**
   * Grava a situação só se `atualizadoEm` ainda é o lido por quem decidiu; `false` = outra
   * execução gravou antes. `atualizadoEm` passa a ser `instante`.
   */
  gravarSituacao(
    tenantId: TenantId,
    atualizadoEmLido: Date | null,
    nova: NovaSituacaoWhatsapp,
    instante: Date,
  ): Promise<boolean>;
  /** Lojas `conectado` ou `conectando`: só o tenantId (varredura, seção 11.23). */
  listarParaVarredura(): Promise<readonly TenantId[]>;
}

export const CONEXAO_WHATSAPP_LOJA = Symbol('CONEXAO_WHATSAPP_LOJA');
