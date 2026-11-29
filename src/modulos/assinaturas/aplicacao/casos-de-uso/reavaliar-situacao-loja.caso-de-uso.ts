import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type {
  ConsultaSituacaoLoja,
  DadosSituacaoLoja,
} from '../../../lojas/aplicacao/portas/situacao-loja.porta';
import type { Assinatura } from '../../dominio/assinatura';
import {
  avisoDeVencimento,
  situacaoDaLoja,
} from '../../dominio/situacao-da-loja';
import type { FilaAvisosAssinatura } from '../portas/fila-avisos-assinatura.porta';
import type { RepositorioAssinaturas } from '../portas/repositorio-assinaturas.porta';
import { registrarErro } from '../../../../compartilhado/observabilidade/registrar-erro';
import { type MensagemEstruturada } from '../../../../compartilhado/observabilidade/campos-registro';

interface Registro {
  error(mensagem: string | MensagemEstruturada): void;
}

/** O que os outros casos de uso chamam depois de gravar a assinatura (seção 11.37). */
export interface Reavaliacao {
  executar(tenantId: TenantId): Promise<void>;
}

/**
 * Reavaliação da situação da loja (seção 11.37, passos 1 a 3; RF33, E6-1 (a), E6-8 (a), E6-12 (b)).
 * Chamada pelo job do webhook, pela varredura, pelo bloqueio do Super Admin e pela leitura da
 * assinatura. Grava só com atualização condicional: rodar duas vezes, ou ao mesmo tempo, dá o
 * mesmo resultado e um e-mail por vencimento (RNF10).
 */
export class ReavaliarSituacaoLoja implements Reavaliacao {
  constructor(
    private readonly lojas: ConsultaSituacaoLoja,
    private readonly assinaturas: RepositorioAssinaturas,
    private readonly filaAvisos: FilaAvisosAssinatura,
    private readonly relogio: Relogio,
    private readonly registro: Registro,
  ) {}

  async executar(tenantId: TenantId): Promise<void> {
    const loja = await this.lojas.obter(tenantId);
    if (loja === null) return;
    const assinatura = await this.assinaturas.obterOuCriar(
      tenantId,
      loja.criadoEm,
    );
    const agora = this.relogio.agora();
    await this.gravarSituacao(tenantId, loja, assinatura, agora);
    await this.avisar(tenantId, assinatura, agora);
  }

  /** Passo 2: perdeu a corrida = outra reavaliação já gravou. */
  private async gravarSituacao(
    tenantId: TenantId,
    loja: DadosSituacaoLoja,
    assinatura: Assinatura,
    agora: Date,
  ): Promise<void> {
    const nova = situacaoDaLoja(
      assinatura,
      loja.bloqueadaPeloSuperAdmin,
      agora,
    );
    if (nova !== loja.situacao) {
      await this.lojas.gravarSituacao(tenantId, loja.situacao, nova);
    }
  }

  /** Passo 3: marca o aviso antes de enfileirar; só quem marcou enfileira. */
  private async avisar(
    tenantId: TenantId,
    assinatura: Assinatura,
    agora: Date,
  ): Promise<void> {
    const aviso = avisoDeVencimento(assinatura, agora);
    if (aviso === null) return;
    const troca = {
      vencimentoEm: aviso.vencimentoEm,
      de: assinatura.avisoVencimentoEm,
      para: aviso.vencimentoEm,
    };
    if (!(await this.assinaturas.trocarAviso(tenantId, troca))) return;
    try {
      await this.filaAvisos.enfileirar(tenantId, aviso);
    } catch (erro) {
      registrarErro(
        this.registro,
        'Falha ao enfileirar o aviso de vencimento da loja.',
        erro,
        { tenantId },
      );
      await this.assinaturas.trocarAviso(tenantId, {
        ...troca,
        de: troca.para,
        para: troca.de,
      });
    }
  }
}
