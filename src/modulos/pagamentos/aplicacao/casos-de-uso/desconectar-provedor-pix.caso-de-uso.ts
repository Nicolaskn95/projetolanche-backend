import type { UnidadeTrabalho } from '../../../../compartilhado/banco/unidade-trabalho.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ConexaoPixLoja } from '../../../lojas/aplicacao/portas/conexao-pix-loja.porta';
import { desconexaoPermitida } from '../../dominio/desconexao';
import { pedidosPixAguardandoPagamento } from '../../dominio/erros-pagamentos';
import type { RepositorioPagamentos } from '../portas/repositorio-pagamentos.porta';

/**
 * Desconecta a loja da sessão do provedor PIX (RF29, E3-6 (b); seção 11.15). A contagem dos
 * pagamentos `pendente` e a remoção das credenciais ficam na mesma unidade de trabalho: a remoção
 * escreve o documento da loja, como a criação do pedido PIX, e as duas não confirmam juntas.
 * Loja já desconectada também termina sem erro.
 */
export class DesconectarProvedorPix {
  constructor(
    private readonly unidade: UnidadeTrabalho,
    private readonly pagamentos: Pick<RepositorioPagamentos, 'contarPendentes'>,
    private readonly conexaoLoja: Pick<ConexaoPixLoja, 'remover'>,
  ) {}

  executar(tenantId: TenantId): Promise<void> {
    return this.unidade.executar(async () => {
      const pendentes = await this.pagamentos.contarPendentes(tenantId);
      if (!desconexaoPermitida(pendentes))
        throw pedidosPixAguardandoPagamento();
      await this.conexaoLoja.remover(tenantId);
    });
  }
}
