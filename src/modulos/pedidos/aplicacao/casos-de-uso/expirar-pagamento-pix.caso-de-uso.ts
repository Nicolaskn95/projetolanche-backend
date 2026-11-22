import type { UnidadeTrabalho } from '../../../../compartilhado/banco/unidade-trabalho.porta';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { PagamentosPix } from '../../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import { ProvedorIndisponivel } from '../../../pagamentos/aplicacao/portas/provedor-pix.porta';
import { decidirPagamentoConsultado } from '../../../pagamentos/dominio/decisao-pagamento';
import type { PagamentoPix } from '../../../pagamentos/dominio/pagamento-pix';
import { comMudanca, expiracaoDoPagamento } from '../../dominio/mudanca-status';
import type { Pedido } from '../../dominio/pedido';
import type { NotificadorPedidos } from '../portas/notificador-pedidos.porta';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';
import type { ConfirmarPagamentoPix } from './confirmar-pagamento-pix.caso-de-uso';

/** O que o job fez, para o consumidor registrar no log (RNF13): nunca token nem Copia e Cola. */
export type ResultadoExpiracao =
  | { readonly tipo: 'confirmado' | 'sem_efeito' }
  | {
      readonly tipo: 'expirado';
      /** O provedor não respondeu ou a loja está sem credenciais: expirou sem conferir (seção 11.18, passo 2). */
      readonly semConsulta: boolean;
      readonly tenantId: TenantId;
      readonly numeroPedido: number;
    };

/** Uma das duas atualizações condicionais não valeu: a transação é desfeita (seção 11.18, passo 3). */
class ExpiracaoNaoAplicada extends Error {}

/**
 * Job `expirar-pagamento` (seção 11.18; seção 5.4 dos requisitos: "sem pagamento, o pedido passa
 * a Cancelado automaticamente"). Antes de cancelar, pergunta ao provedor: pago no último minuto
 * confirma pelo mesmo caso de uso da notificação. Provedor fora ou loja sem credenciais não
 * seguram o cancelamento; se o PIX tiver sido pago, a notificação seguinte é estornada. Mudança
 * condicional à situação lida: job repetido ou atrasado não faz nada.
 */
export class ExpirarPagamentoPix {
  constructor(
    private readonly unidade: UnidadeTrabalho,
    private readonly pagamentos: Pick<
      PagamentosPix,
      'buscarPorId' | 'consultarNoProvedor' | 'mudarSituacao'
    >,
    private readonly pedidos: Pick<
      RepositorioPedidos,
      'buscar' | 'mudarStatus'
    >,
    private readonly confirmar: Pick<ConfirmarPagamentoPix, 'executar'>,
    private readonly notificador: Pick<NotificadorPedidos, 'pedidoAtualizado'>,
    private readonly relogio: Relogio,
  ) {}

  async executar(
    tenantId: TenantId,
    pagamentoId: string,
  ): Promise<ResultadoExpiracao> {
    const pagamento = await this.pagamentos.buscarPorId(tenantId, pagamentoId);
    if (pagamento?.situacao !== 'pendente') return { tipo: 'sem_efeito' };
    const pedido = await this.pedidos.buscar(tenantId, pagamento.pedidoId);
    if (pedido === null) return { tipo: 'sem_efeito' };
    const consulta = await this.consultar(tenantId, pagamento);
    if (consulta === 'confirmar') {
      const confirmou = await this.confirmar.executar(
        tenantId,
        pagamento,
        pedido,
      );
      return { tipo: confirmou ? 'confirmado' : 'sem_efeito' };
    }
    return this.expirar(
      tenantId,
      pagamento,
      pedido,
      consulta === 'sem_consulta',
    );
  }

  /** `sem_consulta`: provedor fora ou loja sem credenciais (seção 11.18, passo 2). */
  private async consultar(
    tenantId: TenantId,
    pagamento: PagamentoPix,
  ): Promise<'confirmar' | 'expirar' | 'sem_consulta'> {
    try {
      const resposta = await this.pagamentos.consultarNoProvedor(
        tenantId,
        pagamento.idExterno,
        pagamento.idConta,
      );
      if (resposta.tipo === 'sem_credenciais') return 'sem_consulta';
      const decisao = decidirPagamentoConsultado(
        pagamento.situacao,
        resposta.consultado,
        pagamento.valor,
      );
      return decisao === 'confirmar' ? 'confirmar' : 'expirar';
    } catch (erro) {
      if (erro instanceof ProvedorIndisponivel) return 'sem_consulta';
      throw erro;
    }
  }

  private async expirar(
    tenantId: TenantId,
    pagamento: PagamentoPix,
    pedido: Pedido,
    semConsulta: boolean,
  ): Promise<ResultadoExpiracao> {
    const em = this.relogio.agora();
    const mudanca = expiracaoDoPagamento(em);
    try {
      await this.unidade.executar(async () => {
        const expirou = await this.pagamentos.mudarSituacao(
          tenantId,
          pagamento.id,
          { de: 'pendente', para: 'expirado', em },
        );
        if (!expirou) throw new ExpiracaoNaoAplicada();
        if (!(await this.pedidos.mudarStatus(tenantId, pedido.id, mudanca))) {
          throw new ExpiracaoNaoAplicada();
        }
      });
    } catch (erro) {
      if (erro instanceof ExpiracaoNaoAplicada) return { tipo: 'sem_efeito' };
      throw erro;
    }
    this.notificador.pedidoAtualizado(tenantId, comMudanca(pedido, mudanca), {
      ...pagamento,
      situacao: 'expirado',
    });
    return {
      tipo: 'expirado',
      semConsulta,
      tenantId,
      numeroPedido: pedido.numero,
    };
  }
}
