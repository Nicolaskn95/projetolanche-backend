import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { ConexaoPixLoja } from '../../lojas/aplicacao/portas/conexao-pix-loja.porta';
import {
  chaveIdempotenciaCobranca,
  chaveIdempotenciaEstorno,
  expiracaoDaCobranca,
} from '../dominio/cobranca';
import type { ProvedorPix as NomeProvedorPix } from '../../../contratos';
import {
  cobrancaPixIndisponivel,
  pixIndisponivel,
} from '../dominio/erros-pagamentos';
import type { MudancaDeSituacao } from '../dominio/mudanca-situacao';
import { cpfParaCobranca } from '../dominio/cpf-pagador';
import { vencidoParaVarredura } from '../dominio/varredura';
import type {
  CobrancaGerada,
  PagamentoPix,
  PagamentoPixNovo,
} from '../dominio/pagamento-pix';
import type {
  ConsultaNoProvedor,
  PagamentosPix,
  PedidoDeCobranca,
  ResultadoEstorno,
} from './portas/pagamentos-pix.porta';
import type { CatalogoProvedoresPix } from './portas/catalogo-provedores-pix.porta';
import {
  CredenciaisRecusadas,
  ProvedorIndisponivel,
  type CredenciaisProvedor,
} from './portas/provedor-pix.porta';
import type {
  PagamentoDaNotificacao,
  RepositorioPagamentos,
} from './portas/repositorio-pagamentos.porta';
import type { ServicoCredenciaisPix } from './servico-credenciais-pix';

const SEM_CREDENCIAIS: ConsultaNoProvedor = { tipo: 'sem_credenciais' };

/**
 * Implementa PagamentosPix (ARQUITETURA-BACKEND.md, seção 2.7) para a criação do pedido PIX
 * (seção 11.16): a cobrança no provedor com as credenciais válidas da loja e o pagamento gravado
 * com a reserva da conexão (seção 11.15, "Corrida com a criação do pedido PIX"), e para a confirmação pelo webhook (seção
 * 11.17) a consulta ao provedor e as mudanças de situação.
 */
export class ServicoPagamentosPix implements PagamentosPix {
  constructor(
    private readonly credenciais: Pick<ServicoCredenciaisPix, 'obter'>,
    private readonly catalogo: CatalogoProvedoresPix,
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
      return await this.cobrar(
        resultado.provedor,
        resultado.credenciais,
        pedido,
      );
    } catch (erro) {
      if (erro instanceof ProvedorIndisponivel) throw cobrancaPixIndisponivel();
      if (!(erro instanceof CredenciaisRecusadas)) throw erro;
      // O PIX sai do checkout e o lojista vê `reconectar` no painel (seção 11.15).
      await this.marcarRecusadas(tenantId);
      throw pixIndisponivel();
    }
  }

  async registrar(
    tenantId: TenantId,
    pagamento: PagamentoPixNovo,
  ): Promise<boolean> {
    if (
      !(await this.conexaoLoja.reservarParaPedido(
        tenantId,
        pagamento.provedor,
        pagamento.idConta,
      ))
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

  buscarPorId(
    tenantId: TenantId,
    pagamentoId: string,
  ): Promise<PagamentoPix | null> {
    return this.repositorio.buscarPorId(tenantId, pagamentoId);
  }

  listarEstornosDesde(
    tenantId: TenantId,
    instante: Date,
  ): Promise<PagamentoPix[]> {
    return this.repositorio.listarEstornosDesde(tenantId, instante);
  }

  listarParaVarredura(instante: Date): Promise<PagamentoDaNotificacao[]> {
    return this.repositorio.listarParaVarredura(vencidoParaVarredura(instante));
  }

  buscarPorIdExternoDaNotificacao(
    provedor: NomeProvedorPix,
    idExterno: string,
  ): Promise<PagamentoDaNotificacao | null> {
    return this.repositorio.buscarPorIdExternoDaNotificacao(
      provedor,
      idExterno,
    );
  }

  async consultarNoProvedor(
    tenantId: TenantId,
    idExterno: string,
    provedor: NomeProvedorPix,
    idConta: string,
  ): Promise<ConsultaNoProvedor> {
    const resultado = await this.credenciais.obter(tenantId, {
      provedor,
      idConta,
    });
    if (resultado.tipo === 'indisponivel') throw new ProvedorIndisponivel();
    if (resultado.tipo !== 'validas') return SEM_CREDENCIAIS;
    try {
      const consultado = await this.catalogo
        .obter(provedor)
        .consultarPagamento(resultado.credenciais.tokenAcesso, idExterno);
      return { tipo: 'consultado', consultado };
    } catch (erro) {
      if (!(erro instanceof CredenciaisRecusadas)) throw erro;
      await this.marcarRecusadas(tenantId);
      return SEM_CREDENCIAIS;
    }
  }

  async estornarNoProvedor(
    tenantId: TenantId,
    pagamentoId: string,
    idExterno: string,
    provedor: NomeProvedorPix,
    idConta: string,
  ): Promise<ResultadoEstorno> {
    const resultado = await this.credenciais.obter(tenantId, {
      provedor,
      idConta,
    });
    if (resultado.tipo === 'indisponivel') throw new ProvedorIndisponivel();
    if (resultado.tipo !== 'validas') return { tipo: 'sem_credenciais' };
    try {
      await this.catalogo
        .obter(provedor)
        .estornar(
          resultado.credenciais.tokenAcesso,
          idExterno,
          chaveIdempotenciaEstorno(pagamentoId),
        );
      return { tipo: 'estornado' };
    } catch (erro) {
      if (!(erro instanceof CredenciaisRecusadas)) throw erro;
      await this.marcarRecusadas(tenantId);
      return { tipo: 'sem_credenciais' };
    }
  }

  mudarSituacao(
    tenantId: TenantId,
    pagamentoId: string,
    mudanca: MudancaDeSituacao,
  ): Promise<boolean> {
    return this.repositorio.mudarSituacao(tenantId, pagamentoId, mudanca);
  }

  private marcarRecusadas(tenantId: TenantId): Promise<void> {
    return this.conexaoLoja.marcarCredenciaisRecusadas(
      tenantId,
      this.relogio.agora(),
    );
  }

  private async cobrar(
    provedor: NomeProvedorPix,
    { idConta, tokenAcesso }: CredenciaisProvedor,
    {
      valor,
      descricao,
      chaveIdempotencia,
      cpfPagador,
      nomePagador,
    }: PedidoDeCobranca,
  ): Promise<CobrancaGerada> {
    const adaptador = this.catalogo.obter(provedor);
    const cpf = cpfParaCobranca(adaptador.exigeCpfPagador, cpfPagador);
    const expiraEm = expiracaoDaCobranca(this.relogio.agora());
    const cobranca = await adaptador.criarCobranca(tokenAcesso, {
      valor,
      descricao,
      referencia: chaveIdempotencia,
      chaveIdempotencia: chaveIdempotenciaCobranca(chaveIdempotencia, valor),
      expiraEm,
      cpfPagador: cpf,
      nomePagador,
    });
    return { provedor, idConta, ...cobranca, expiraEm };
  }
}
