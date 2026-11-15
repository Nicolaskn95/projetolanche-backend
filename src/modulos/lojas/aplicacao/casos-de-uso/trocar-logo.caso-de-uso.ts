import type { LojaPainel } from '../../../../contratos';
import type {
  ArquivoEnviado,
  ChaveDaImagem,
  GravacaoImagens,
} from '../../../../compartilhado/imagens/gravacao-imagens';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { pastaLogo, type Loja } from '../../dominio/loja';
import { daSessao, lojaPainelDe } from '../loja-painel';
import type { RepositorioLojas } from '../portas/repositorio-lojas.porta';

/**
 * Logo da loja da sessão (RF12, RNF17). Cada envio grava em chave nova (a URL muda e não fica
 * imagem antiga em cache) e remove o arquivo anterior (GravacaoImagens.enviar).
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
    const { anterior, chave } = await this.imagens.enviar(
      arquivo,
      pastaLogo(tenantId),
      this.logoDa(tenantId),
    );
    return lojaPainelDe({ ...anterior, logoChave: chave }, this.imagens);
  }

  /** Sem logo, não há o que remover: termina sem erro. */
  remover(tenantId: TenantId): Promise<void> {
    return this.imagens.retirar(this.logoDa(tenantId));
  }

  private logoDa(tenantId: TenantId): ChaveDaImagem<Loja> {
    return {
      trocar: async (logoChave) =>
        daSessao(await this.repositorio.substituirLogo(tenantId, logoChave)),
      de: (loja) => loja.logoChave,
    };
  }
}
