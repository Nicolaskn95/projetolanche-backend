import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { ConexaoWhatsappLoja } from '../../src/modulos/lojas/aplicacao/portas/conexao-whatsapp-loja.porta';
import {
  WHATSAPP_LOJA_PADRAO,
  type NovaSituacaoWhatsapp,
  type WhatsappLoja,
} from '../../src/modulos/lojas/dominio/whatsapp-loja';

export type EstadoWhatsappMemoria = WhatsappLoja & {
  readonly tokenWebhookHash: string | null;
};

/**
 * Implementação em memória de `ConexaoWhatsappLoja` para testes de unidade dos casos de uso do
 * módulo `whatsapp`. Cada tenant precisa ser cadastrado por `registrar(tenantId)`; ausência
 * representa loja removida.
 */
export class ConexaoWhatsappLojaMemoria implements ConexaoWhatsappLoja {
  readonly lojas = new Map<TenantId, EstadoWhatsappMemoria>();

  registrar(
    tenantId: TenantId,
    inicial: Partial<EstadoWhatsappMemoria> = {},
  ): void {
    this.lojas.set(tenantId, {
      ...WHATSAPP_LOJA_PADRAO,
      tokenWebhookHash: null,
      ...inicial,
    });
  }

  obter(tenantId: TenantId): Promise<WhatsappLoja | null> {
    const atual = this.lojas.get(tenantId);
    if (!atual) return Promise.resolve(null);
    const { tokenWebhookHash: _, ...semToken } = atual;
    return Promise.resolve(semToken);
  }

  buscarPorTokenWebhook(
    hash: string,
  ): Promise<{ tenantId: TenantId; instancia: string | null } | null> {
    for (const [tenantId, estado] of this.lojas.entries()) {
      if (estado.tokenWebhookHash === hash) {
        return Promise.resolve({ tenantId, instancia: estado.instancia });
      }
    }
    return Promise.resolve(null);
  }

  gravarToken(tenantId: TenantId, hash: string): Promise<void> {
    const atual = this.lojas.get(tenantId);
    if (atual) {
      this.lojas.set(tenantId, { ...atual, tokenWebhookHash: hash });
    }
    return Promise.resolve();
  }

  gravarInstancia(tenantId: TenantId, instancia: string | null): Promise<void> {
    const atual = this.lojas.get(tenantId);
    if (atual) {
      this.lojas.set(tenantId, { ...atual, instancia });
    }
    return Promise.resolve();
  }

  gravarSituacao(
    tenantId: TenantId,
    atualizadoEmLido: Date | null,
    nova: NovaSituacaoWhatsapp,
    instante: Date,
  ): Promise<boolean> {
    const atual = this.lojas.get(tenantId);
    const igual =
      (atual?.atualizadoEm?.getTime() ?? null) ===
      (atualizadoEmLido?.getTime() ?? null);
    if (!atual || !igual) return Promise.resolve(false);
    this.lojas.set(tenantId, {
      ...atual,
      ...nova,
      atualizadoEm: instante,
    });
    return Promise.resolve(true);
  }

  listarParaVarredura(): Promise<readonly TenantId[]> {
    const ids: TenantId[] = [];
    for (const [tenantId, estado] of this.lojas.entries()) {
      if (estado.situacao === 'conectado' || estado.situacao === 'conectando') {
        ids.push(tenantId);
      }
    }
    return Promise.resolve(ids);
  }
}
