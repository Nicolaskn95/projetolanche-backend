import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ConexaoWhatsappLoja } from '../../../lojas/aplicacao/portas/conexao-whatsapp-loja.porta';
import type { WhatsappLoja } from '../../../lojas/dominio/whatsapp-loja';
import {
  decidirConexaoWhatsapp,
  type DecisaoConexaoWhatsapp,
} from '../../dominio/decidir-conexao-whatsapp';
import type { NotificadorWhatsapp } from '../portas/notificador-whatsapp.porta';
import type { ProvedorWhatsapp } from '../portas/provedor-whatsapp.porta';

/**
 * Job `atualizar-conexao` (RF30, RNF02; seção 11.23): consulta o estado real na Evolution API,
 * decide com `decidirConexaoWhatsapp`, grava de forma condicional ao `atualizadoEm` lido e só
 * emite `whatsapp:atualizado` quando esta execução foi quem gravou.
 */
export class AtualizarConexaoWhatsapp {
  constructor(
    private readonly conexaoLoja: Pick<
      ConexaoWhatsappLoja,
      'obter' | 'gravarInstancia' | 'gravarSituacao'
    >,
    private readonly provedor: Pick<ProvedorWhatsapp, 'consultarConexao'>,
    private readonly notificador: NotificadorWhatsapp,
    private readonly relogio: Relogio,
  ) {}

  async executar(tenantId: TenantId): Promise<void> {
    const atual = await this.conexaoLoja.obter(tenantId);
    if (atual === null || atual.instancia === null) return;
    const consultada = await this.provedor.consultarConexao(atual.instancia);
    const agora = this.relogio.agora();
    const decisao = decidirConexaoWhatsapp(atual, consultada, agora);
    await this.aplicar(tenantId, atual, decisao, agora);
  }

  private async aplicar(
    tenantId: TenantId,
    atual: WhatsappLoja,
    { nova, limparInstancia }: DecisaoConexaoWhatsapp,
    agora: Date,
  ): Promise<void> {
    if (nova === null) {
      await this.limparSePreciso(tenantId, limparInstancia);
      return;
    }
    const gravou = await this.conexaoLoja.gravarSituacao(
      tenantId,
      atual.atualizadoEm,
      nova,
      agora,
    );
    if (!gravou) return;
    await this.limparSePreciso(tenantId, limparInstancia);
    this.notificador.conexaoAtualizada(
      tenantId,
      {
        ...atual,
        ...nova,
        instancia: limparInstancia ? null : atual.instancia,
        atualizadoEm: agora,
      },
      null,
    );
  }

  private async limparSePreciso(
    tenantId: TenantId,
    limparInstancia: boolean,
  ): Promise<void> {
    if (limparInstancia) {
      await this.conexaoLoja.gravarInstancia(tenantId, null);
    }
  }
}
