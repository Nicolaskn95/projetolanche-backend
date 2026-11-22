import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { ConexaoPixLoja } from '../../lojas/aplicacao/portas/conexao-pix-loja.porta';
import {
  chaveIdempotenciaCobranca,
  expiracaoDaCobranca,
} from '../dominio/cobranca';
import {
  cobrancaPixIndisponivel,
  pixIndisponivel,
} from '../dominio/erros-pagamentos';
import type {
  CobrancaGerada,
  PagamentoPix,
  PagamentoPixNovo,
} from '../dominio/pagamento-pix';
import type {
  PagamentosPix,
  PedidoDeCobranca,
} from './portas/pagamentos-pix.porta';
import {
  CredenciaisRecusadas,
  ProvedorIndisponivel,
  type CredenciaisProvedor,
  type ProvedorPix,
} from './portas/provedor-pix.porta';
import type { RepositorioPagamentos } from './portas/repositorio-pagamentos.porta';
import type { ServicoCredenciaisPix } from './servico-credenciais-pix';

/**
 * Implementa PagamentosPix (ARQUITETURA-BACKEND.md, seção 2.7) para a criação do pedido PIX
 * (seção 11.16): a cobrança no provedor com as credenciais válidas da loja e o pagamento gravado
 * com a reserva da conexão (seção 11.15, "Corrida com a criação do pedido PIX").
 */
export class ServicoPagamentosPix implements PagamentosPix {
  constructor(
    private readonly credenciais: Pick<ServicoCredenciaisPix, 'obter'>,
    private readonly provedor: ProvedorPix,
    private readonly conexaoLoja: ConexaoPixLoja,
    private readonly repositorio: RepositorioPagamentos,
    private readonly relogio: Relogio,
  ) {}

  async gerarCobranca(
    tenantId: TenantId,
    pedido: PedidoDeCobranca,
  ): Promise<CobrancaGerada> {
    const resultado = await this.credenciais.obter(tenantId);
    if (resultado.tipo === 'indisponivel') throw cobrancaPixIndisponivel();
    if (resultado.tipo !== 'validas') throw pixIndisponivel();
    try {
      return await this.cobrar(resultado.credenciais, pedido);
    } catch (erro) {
      if (erro instanceof ProvedorIndisponivel) throw cobrancaPixIndisponivel();
      if (!(erro instanceof CredenciaisRecusadas)) throw erro;
      // O PIX sai do checkout e o lojista vê `reconectar` no painel (seção 11.15).
      await this.conexaoLoja.marcarCredenciaisRecusadas(
        tenantId,
        this.relogio.agora(),
      );
      throw pixIndisponivel();
    }
  }

  async registrar(
    tenantId: TenantId,
    pagamento: PagamentoPixNovo,
  ): Promise<boolean> {
    if (
      !(await this.conexaoLoja.reservarParaPedido(tenantId, pagamento.idConta))
    ) {
      return false;
    }
    await this.repositorio.inserir(tenantId, pagamento);
    return true;
  }

  buscarPorPedido(
    tenantId: TenantId,
    pedidoId: string,
  ): Promise<PagamentoPix | null> {
    return this.repositorio.buscarPorPedido(tenantId, pedidoId);
  }

  private async cobrar(
    { idConta, tokenAcesso }: CredenciaisProvedor,
    { valor, descricao, chaveIdempotencia }: PedidoDeCobranca,
  ): Promise<CobrancaGerada> {
    const cobranca = await this.provedor.criarCobranca(tokenAcesso, {
      valor,
      descricao,
      referencia: chaveIdempotencia,
      chaveIdempotencia: chaveIdempotenciaCobranca(chaveIdempotencia, valor),
      expiraEm: expiracaoDaCobranca(this.relogio.agora()),
    });
    return { provedor: this.provedor.nome, idConta, ...cobranca };
  }
}
