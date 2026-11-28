import type { CupomValidado, ValidarCupomEntrada } from '../../../../contratos';
import { ErroAplicacao } from '../../../../compartilhado/erros/erro-aplicacao';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import type { CuponsParaPedido } from '../portas/cupons-para-pedido.porta';

/**
 * Validação do cupom no checkout (RF18, seção 11.28). Não reserva uso: só mostra o desconto ou o
 * motivo. O subtotal vem do navegador e só decide o que esta resposta mostra (RNF08).
 */
export class ValidarCupom {
  constructor(
    private readonly lojas: ResolucaoTenant,
    private readonly cupons: CuponsParaPedido,
    private readonly relogio: Relogio,
  ) {}

  async validar(
    slug: string,
    { codigo, subtotal, whatsapp }: ValidarCupomEntrada,
  ): Promise<CupomValidado> {
    const tenantId = await this.lojas.porSlug(slug);
    const avaliacao = await this.cupons.avaliar(
      tenantId,
      { codigo, whatsapp, subtotal },
      this.relogio.agora(),
    );
    if (avaliacao.tipo === 'invalido') {
      throw new ErroAplicacao('CUPOM_INVALIDO', avaliacao.mensagem, [
        { campo: 'codigo', mensagem: avaliacao.mensagem },
      ]);
    }
    return { codigo: avaliacao.codigo, desconto: avaliacao.desconto };
  }
}
