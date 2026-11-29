import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ConsultaSituacaoLoja } from '../../../lojas/aplicacao/portas/situacao-loja.porta';
import type { RepositorioAssinaturas } from '../portas/repositorio-assinaturas.porta';
import type { Reavaliacao } from './reavaliar-situacao-loja.caso-de-uso';
import { registrarErro } from '../../../../compartilhado/observabilidade/registrar-erro';
import { type MensagemEstruturada } from '../../../../compartilhado/observabilidade/campos-registro';

/** Lojas lidas por página: a varredura não carrega todas de uma vez. */
export const LOJAS_POR_PAGINA = 200;

/** Quem terminou o teste nas últimas 24 horas é reavaliado (`teste` → `ativa`; seção 12.1). */
const JANELA_FIM_TESTE_MS = 24 * 60 * 60 * 1000;

interface Registro {
  error(mensagem: string | MensagemEstruturada): void;
}

/**
 * Job `varrer-assinaturas` (RF32, RF33; seções 11.35 e 11.37): 1) cria a assinatura em teste das
 * lojas que ainda não têm, e não mexe nas que têm; 2) grava o vencimento nos documentos sem ele;
 * 3) reavalia as lojas que venceram ou terminaram o teste há pouco. Cada loja é um passo
 * independente: o erro de uma vai para o log com o `tenantId` e não impede as outras.
 */
export class VarrerAssinaturas {
  constructor(
    private readonly lojas: ConsultaSituacaoLoja,
    private readonly assinaturas: RepositorioAssinaturas,
    private readonly reavaliar: Reavaliacao,
    private readonly relogio: Relogio,
    private readonly registro: Registro,
  ) {}

  /** Devolve quantas assinaturas criou. */
  async executar(): Promise<number> {
    const criadas = await this.criarAsQueFaltam();
    await this.assinaturas.completarVencimentos();
    await this.reavaliarVencidas();
    return criadas;
  }

  private async criarAsQueFaltam(): Promise<number> {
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
      registrarErro(
        this.registro,
        'Falha ao criar a assinatura da loja.',
        erro,
        { tenantId },
      );
      return false;
    }
  }

  private async reavaliarVencidas(): Promise<void> {
    const agora = this.relogio.agora();
    const fimTesteDesde = new Date(agora.getTime() - JANELA_FIM_TESTE_MS);
    let depoisDe: TenantId | null = null;
    for (;;) {
      const pagina = await this.assinaturas.listarParaReavaliar(
        agora,
        fimTesteDesde,
        depoisDe,
        LOJAS_POR_PAGINA,
      );
      for (const tenantId of pagina) await this.reavaliarUma(tenantId);
      if (pagina.length < LOJAS_POR_PAGINA) return;
      depoisDe = pagina[pagina.length - 1];
    }
  }

  private async reavaliarUma(tenantId: TenantId): Promise<void> {
    try {
      await this.reavaliar.executar(tenantId);
    } catch (erro) {
      registrarErro(this.registro, 'Falha ao reavaliar a loja.', erro, {
        tenantId,
      });
    }
  }
}
