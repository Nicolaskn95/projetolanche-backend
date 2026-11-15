import type { LojaPainel } from '../../../../contratos';
import type {
  ArquivoEnviado,
  GravacaoImagens,
} from '../../../../compartilhado/imagens/gravacao-imagens';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { pastaLogo } from '../../dominio/loja';
import { daSessao, lojaPainelDe } from '../loja-painel';
import type { RepositorioLojas } from '../portas/repositorio-lojas.porta';

/**
 * Logo da loja da sessão (RF12, RNF17). Cada envio grava em chave nova (a URL muda e não fica
 * imagem antiga em cache) e remove o arquivo anterior. A troca da chave no banco é uma operação
 * só, que devolve a chave anterior: dois envios simultâneos removem, cada um, o arquivo que
 * substituíram.
 */
export class TrocarLogo {
  constructor(
    private readonly repositorio: RepositorioLojas,
    private readonly imagens: GravacaoImagens,
  ) {}

  /** Arquivo ausente, de outro tipo ou ilegível: erro da GravacaoImagens, sem mudar nada. */
  async enviar(
    tenantId: TenantId,
    arquivo: ArquivoEnviado | undefined,
  ): Promise<LojaPainel> {
    const logoChave = await this.imagens.gravar(arquivo, pastaLogo(tenantId));
    const anterior = await this.substituir(tenantId, logoChave);
    return lojaPainelDe({ ...anterior, logoChave }, this.imagens);
  }

  /** Sem logo, não há o que remover: termina sem erro. */
  async remover(tenantId: TenantId): Promise<void> {
    await this.substituir(tenantId, null);
  }

  private async substituir(tenantId: TenantId, logoChave: string | null) {
    const anterior = daSessao(
      await this.repositorio.substituirLogo(tenantId, logoChave),
    );
    if (anterior.logoChave !== null) {
      await this.imagens.remover(anterior.logoChave);
    }
    return anterior;
  }
}
