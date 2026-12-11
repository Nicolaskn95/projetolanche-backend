import type { UnidadeTrabalho } from '../../../../compartilhado/banco/unidade-trabalho.porta';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { PagamentosPix } from '../../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import { ProvedorIndisponivel } from '../../../pagamentos/aplicacao/portas/provedor-pix.porta';
import { decidirPagamentoConsultado } from '../../../pagamentos/dominio/decisao-pagamento';
import type { PagamentoPix } from '../../../pagamentos/dominio/pagamento-pix';
import { comMudanca, expiracaoDoPagamento } from '../../dominio/mudanca-status';
import type { Pedido } from '../../dominio/pedido';
import {
  devolverUsoDoCupom,
  type CuponsDoEncerramento,
} from '../gravacao-do-encerramento';
import { agendarMensagemDaMudanca } from '../mensagem-ao-cliente';
import type { AgendadorMensagens } from '../portas/agendador-mensagens.porta';
import type { AgendadorPix } from '../portas/agendador-pix.porta';
import type { NotificadorPedidos } from '../portas/notificador-pedidos.porta';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';
import type { ConfirmarPagamentoPix } from './confirmar-pagamento-pix.caso-de-uso';
import type { DivergenciaDeValor } from './processar-notificacao-pagamento-pix.caso-de-uso';

/** O que o job fez, para o consumidor registrar no log (RNF13): nunca token nem Copia e Cola. */
export type ResultadoExpiracao =
  | { readonly tipo: 'confirmado' | 'sem_efeito' }
  | {
      readonly tipo: 'expirado';
      /** O provedor não respondeu ou a loja está sem credenciais: expirou sem conferir (seção 11.18, passo 2). */
      readonly semConsulta: boolean;
      readonly tenantId: TenantId;
      readonly numeroPedido: number;
      /** O provedor aprovou outro valor que o cobrado (E3-7 b): o consumidor registra o erro. */
      readonly valorDivergente?: DivergenciaDeValor;
    };

/** O que a consulta antes de expirar decidiu (seção 11.18, passo 2). */
interface ConsultaAoExpirar {
  /** Provedor fora ou loja sem credenciais: expirou sem conferir. */
  readonly semConsulta: boolean;
  /** Agenda a reconsulta depois da expiração (B29): provedor fora ou valor diferente aprovado. */
  readonly reconsultar: boolean;
  readonly valorDivergente?: DivergenciaDeValor;
}

const EXPIRAR_SEM_NOVIDADE: ConsultaAoExpirar = {
  semConsulta: false,
  reconsultar: false,
};

/** Uma das duas atualizações condicionais não valeu: a transação é desfeita (seção 11.18, passo 3). */
class ExpiracaoNaoAplicada extends Error {}

/**
 * Job `expirar-pagamento` (seção 11.18; seção 5.4 dos requisitos: "sem pagamento, o pedido passa
 * a Cancelado automaticamente"). Antes de cancelar, pergunta ao provedor: pago no último minuto
 * confirma pelo mesmo caso de uso da notificação. Provedor fora ou loja sem credenciais não
 * seguram o cancelamento; se o PIX tiver sido pago, a notificação seguinte é estornada. Provedor
 * fora ou valor diferente aprovado agendam a reconsulta depois de cancelar (E3-7 b). O pedido
 * com cupom devolve o uso na mesma transação (seção 11.29). Mudança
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
    private readonly agendador: Pick<AgendadorPix, 'agendarReconsulta'>,
    private readonly relogio: Relogio,
    private readonly mensagens: AgendadorMensagens,
    private readonly cupons: CuponsDoEncerramento,
  ) {}

  async executar(
    tenantId: TenantId,
    pagamentoId: string,
  ): Promise<ResultadoExpiracao> {
    const pagamento = await this.pagamentos.buscarPorId(tenantId, pagamentoId);
    if (pagamento?.situacao !== 'pendente') return { tipo: 'sem_efeito' };
    const pedido = await this.pedidos.buscar(tenantId, pagamento.pedidoId);
    if (pedido === null) return { tipo: 'sem_efeito' };
    const consulta = await this.consultar(tenantId, pagamento, pedido.numero);
    if (consulta === 'confirmar') {
      const confirmou = await this.confirmar.executar(
        tenantId,
        pagamento,
        pedido,
      );
      return { tipo: confirmou ? 'confirmado' : 'sem_efeito' };
    }
    const resultado = await this.expirar(tenantId, pagamento, pedido, consulta);
    if (resultado.tipo === 'expirado' && consulta.reconsultar) {
      await this.agendador.agendarReconsulta(
        tenantId,
        pagamento.provedor,
        pagamento.idExterno,
        pagamento.id,
        pedido.numero,
      );
    }
    return resultado;
  }

  private async consultar(
    tenantId: TenantId,
    pagamento: PagamentoPix,
    numeroPedido: number,
  ): Promise<'confirmar' | ConsultaAoExpirar> {
    try {
      const resposta = await this.pagamentos.consultarNoProvedor(
        tenantId,
        pagamento.idExterno,
        pagamento.provedor,
        pagamento.idConta,
      );
      if (resposta.tipo === 'sem_credenciais') {
        return { semConsulta: true, reconsultar: false };
      }
      const decisao = decidirPagamentoConsultado(
        pagamento.situacao,
        resposta.consultado,
        pagamento.valor,
      );
      if (decisao === 'confirmar') return 'confirmar';
      if (decisao !== 'valor_divergente') return EXPIRAR_SEM_NOVIDADE;
      return {
        semConsulta: false,
        reconsultar: true,
        valorDivergente: {
          tenantId,
          numeroPedido,
          valorCobrado: pagamento.valor,
          valorRecebido: resposta.consultado.valor,
        },
      };
    } catch (erro) {
      if (erro instanceof ProvedorIndisponivel) {
        return { semConsulta: true, reconsultar: true };
      }
      throw erro;
    }
  }

  private async expirar(
    tenantId: TenantId,
    pagamento: PagamentoPix,
    pedido: Pedido,
    { semConsulta, valorDivergente }: ConsultaAoExpirar,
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
        await devolverUsoDoCupom(this.cupons, tenantId, pedido, mudanca);
      });
    } catch (erro) {
      if (erro instanceof ExpiracaoNaoAplicada) return { tipo: 'sem_efeito' };
      throw erro;
    }
    this.notificador.pedidoAtualizado(tenantId, comMudanca(pedido, mudanca), {
      ...pagamento,
      situacao: 'expirado',
    });
    await agendarMensagemDaMudanca(
      this.mensagens,
      tenantId,
      pedido,
      mudanca.registro.status,
    );
    return {
      tipo: 'expirado',
      semConsulta,
      tenantId,
      numeroPedido: pedido.numero,
      ...(valorDivergente === undefined ? {} : { valorDivergente }),
    };
  }
}
