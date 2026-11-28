import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ConsultaSituacaoLoja } from '../../../lojas/aplicacao/portas/situacao-loja.porta';
import type { AssinaturasParaCadastro } from '../portas/repositorio-assinaturas.porta';

/** Lojas lidas por página: a varredura não carrega todas de uma vez. */
export const LOJAS_POR_PAGINA = 200;

interface Registro {
  error(mensagem: string): void;
}

/**
 * Job `varrer-assinaturas` (RF32; seções 11.35 e 11.37): cria a assinatura em teste das lojas que
 * ainda não têm, e não mexe nas que têm. Cada loja é um passo independente: o erro de uma vai para
 * o log com o `tenantId` e não impede as outras.
 */
export class VarrerAssinaturas {
  constructor(
    private readonly lojas: ConsultaSituacaoLoja,
    private readonly assinaturas: AssinaturasParaCadastro,
    private readonly registro: Registro,
  ) {}

  /** Devolve quantas assinaturas criou. */
  async executar(): Promise<number> {
    let criadas = 0;
    let depoisDe: TenantId | null = null;
    for (;;) {
      const pagina = await this.lojas.listarParaVarredura(
        depoisDe,
        LOJAS_POR_PAGINA,
      );
      for (const { tenantId, criadoEm } of pagina) {
        if (await this.criarSeFaltar(tenantId, criadoEm)) criadas += 1;
      }
      if (pagina.length < LOJAS_POR_PAGINA) return criadas;
      depoisDe = pagina[pagina.length - 1].tenantId;
    }
  }

  private async criarSeFaltar(
    tenantId: TenantId,
    criadoEm: Date,
  ): Promise<boolean> {
    try {
      return await this.assinaturas.criarEmTeste(tenantId, criadoEm);
    } catch (erro) {
      this.registro.error(
        `Falha ao criar a assinatura da loja ${tenantId}: ${(erro as Error).message}`,
      );
      return false;
    }
  }
}
