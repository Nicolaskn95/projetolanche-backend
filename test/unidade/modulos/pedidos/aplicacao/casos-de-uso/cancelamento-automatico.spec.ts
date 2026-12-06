import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { GerirEntregadores } from '../../../../../../src/modulos/entregadores/aplicacao/casos-de-uso/gerir-entregadores.caso-de-uso';
import { AvancarStatusPedido } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/avancar-status-pedido.caso-de-uso';
import { CancelarPedidoCliente } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/cancelar-pedido-cliente.caso-de-uso';
import { CancelarPorFaltaDeResposta } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/cancelar-por-falta-de-resposta.caso-de-uso';
import { RecusarPedido } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/recusar-pedido.caso-de-uso';
import { VarrerPedidosNovos } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/varrer-pedidos-novos.caso-de-uso';
import { MudancaNoPainel } from '../../../../../../src/modulos/pedidos/aplicacao/mudanca-no-painel';
import type { Pedido } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import { AgendadorCancelamentoMemoria } from '../../../../../apoio/agendador-cancelamento.memoria';
import { AgendadorMensagensMemoria } from '../../../../../apoio/agendador-mensagens.memoria';
import { AgendadorPixMemoria } from '../../../../../apoio/agendador-pix.memoria';
import { CuponsEmMemoria } from '../../../../../apoio/cupons-em-memoria';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import {
  NotificadorPedidosMemoria,
  RepositorioPedidosMemoria,
} from '../../../../../apoio/pedidos-em-memoria';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { RepositorioEntregadoresMemoria } from '../../../../../apoio/repositorio-entregadores.memoria';
import { RepositorioPagamentosMemoria } from '../../../../../apoio/repositorio-pagamentos.memoria';
import { ResolucaoTenantMemoria } from '../../../../../apoio/resolucao-tenant.memoria';
import { UnidadeTrabalhoFalsa } from '../../../../../apoio/unidade-trabalho.falsa';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const ENTRADA = new Date('2026-11-20T22:00:00.000Z');
const LIMITE = new Date('2026-11-20T22:15:00.000Z');
const ANTES = new Date('2026-11-20T22:14:59.999Z');
const DEPOIS = new Date('2026-11-20T22:15:30.000Z');
const MOTIVO = 'A loja não confirmou seu pedido a tempo.';
const TOKEN = 'T'.repeat(43);

describe('cancelamento automático por falta de resposta (RF37, seção 5.7)', () => {
  let pedidos: RepositorioPedidosMemoria;
  let pagamentos: RepositorioPagamentosMemoria;
  let cupons: CuponsEmMemoria;
  let agendador: AgendadorPixMemoria;
  let mensagens: AgendadorMensagensMemoria;
  let notificador: NotificadorPedidosMemoria;
  let unidade: UnidadeTrabalhoFalsa;
  let relogio: RelogioFixo;
  let cancelarJob: CancelarPorFaltaDeResposta;

  function gravar(campos: Partial<Pedido> = {}, tenantId = ANA): void {
    pedidos.pedidos.push({
      ...pedidoDeTeste({
        status: 'novo',
        historicoStatus: [{ status: 'novo', em: ENTRADA }],
        prazoAceiteMinutos: 15,
        limiteAceiteEm: LIMITE,
        tokenAcompanhamento: TOKEN,
        ...campos,
      }),
      tenantId,
    });
  }

  async function gravarPixPago(tenantId = ANA): Promise<void> {
    gravar({ formaPagamento: 'pix' }, tenantId);
    await pagamentos.inserir(tenantId, {
      pedidoId: 'pedido-1',
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      idExterno: 'pix-1',
      copiaECola: 'copia-e-cola',
      expiraEm: new Date('2026-11-20T21:50:00.000Z'),
      valor: 1500,
    });
    pagamentos.pagamentos = pagamentos.pagamentos.map((p) => ({
      ...p,
      situacao: 'aprovado',
    }));
  }

  const comRelogio = (r: RelogioFixo) =>
    new CancelarPorFaltaDeResposta(
      new MudancaNoPainel(
        pedidos,
        r,
        notificador,
        pagamentos,
        unidade,
        agendador,
        mensagens,
        cupons.servico,
      ),
      notificador,
    );

  const pedidoGravado = (tenantId = ANA) =>
    pedidos.pedidos.find((p) => p.tenantId === tenantId)!;

  beforeEach(() => {
    pedidos = new RepositorioPedidosMemoria();
    pagamentos = new RepositorioPagamentosMemoria();
    cupons = new CuponsEmMemoria();
    agendador = new AgendadorPixMemoria();
    mensagens = new AgendadorMensagensMemoria();
    notificador = new NotificadorPedidosMemoria();
    unidade = new UnidadeTrabalhoFalsa();
    relogio = new RelogioFixo(DEPOIS);
    cancelarJob = comRelogio(relogio);
  });

  describe('job cancelar-por-falta-de-resposta', () => {
    it('aceite do RF37: novo além do prazo vira cancelado, com o motivo, a origem e o histórico; mensagem ao cliente e os dois avisos, nessa ordem', async () => {
      gravar();

      await cancelarJob.executar(ANA, 'pedido-1');

      const gravado = pedidoGravado();
      expect(gravado).toMatchObject({
        status: 'cancelado',
        motivoCancelamento: MOTIVO,
        origemCancelamento: 'falta_resposta',
        canceladoEm: DEPOIS,
        historicoStatus: [
          { status: 'novo', em: ENTRADA },
          { status: 'cancelado', em: DEPOIS },
        ],
      });
      expect(mensagens.mensagens).toEqual([
        {
          tenantId: ANA,
          pedidoId: 'pedido-1',
          status: 'cancelado',
          numeroPedido: 12,
        },
      ]);
      expect(notificador.avisos).toEqual([
        'pedidoAtualizado',
        'pedidoCanceladoAutomaticamente',
      ]);
      expect(notificador.lojasAvisadas).toEqual([ANA, ANA]);
      const { tenantId: _t, ...semTenant } = gravado;
      expect(notificador.atualizados).toEqual([semTenant]);
      expect(notificador.canceladosAutomaticamente).toEqual([semTenant]);
      expect(notificador.pagamentosAvisados).toEqual([null, null]);
      expect(agendador.estornos).toEqual([]);
    });

    it('aceite do RF37: PIX pago vai a estorno_pendente na mesma transação, e o estorno é agendado depois dela', async () => {
      await gravarPixPago();
      agendador.aoAgendar = () => expect(unidade.emAndamento).toBe(false);

      await cancelarJob.executar(ANA, 'pedido-1');

      expect(pagamentos.pagamentos[0].situacao).toBe('estorno_pendente');
      expect(agendador.estornos).toEqual([
        {
          tenantId: ANA,
          pagamentoId: pagamentos.pagamentos[0].id,
          numeroPedido: 12,
        },
      ]);
      expect(notificador.pagamentosAvisados).toEqual([
        expect.objectContaining({ situacao: 'estorno_pendente' }),
        expect.objectContaining({ situacao: 'estorno_pendente' }),
      ]);
    });

    it('aceite do RF37: o uso do cupom volta (seção 5.5)', async () => {
      gravar();
      const cupom = await cupons.reservado(ANA, pedidoGravado());
      pedidos.pedidos[0] = { ...pedidos.pedidos[0], cupom };

      await cancelarJob.executar(ANA, 'pedido-1');

      expect(await cupons.usosRealizados(ANA, cupom.cupomId)).toBe(0);
    });

    it('RNF10: o job repetido não muda de novo, nem manda outra mensagem, estorno ou aviso', async () => {
      await gravarPixPago();

      await cancelarJob.executar(ANA, 'pedido-1');
      await cancelarJob.executar(ANA, 'pedido-1');

      expect(pedidoGravado().historicoStatus).toHaveLength(2);
      expect(mensagens.mensagens).toHaveLength(1);
      expect(agendador.estornos).toHaveLength(1);
      expect(notificador.avisos).toHaveLength(2);
    });

    it('RNF10: duas execuções em paralelo cancelam uma vez só', async () => {
      await gravarPixPago();

      await Promise.all([
        cancelarJob.executar(ANA, 'pedido-1'),
        cancelarJob.executar(ANA, 'pedido-1'),
      ]);

      expect(pedidoGravado().historicoStatus).toHaveLength(2);
      expect(mensagens.mensagens).toHaveLength(1);
      expect(agendador.estornos).toHaveLength(1);
      expect(notificador.canceladosAutomaticamente).toHaveLength(1);
      expect(notificador.atualizados).toHaveLength(1);
    });

    it('antes do limite: nada muda e o job termina sem erro', async () => {
      gravar();
      relogio = new RelogioFixo(ANTES);
      cancelarJob = comRelogio(relogio);

      await cancelarJob.executar(ANA, 'pedido-1');

      expect(pedidoGravado().status).toBe('novo');
      expect(notificador.avisos).toEqual([]);
      expect(mensagens.mensagens).toEqual([]);
    });

    it('seção 12.13: pedido em novo sem prazo gravado não é cancelado', async () => {
      gravar({ prazoAceiteMinutos: null, limiteAceiteEm: null });

      await cancelarJob.executar(ANA, 'pedido-1');

      expect(pedidoGravado().status).toBe('novo');
    });

    it('RNF08: o pedido de outra loja não é lido nem mudado', async () => {
      gravar({}, BETO);

      await cancelarJob.executar(ANA, 'pedido-1');

      expect(pedidoGravado(BETO).status).toBe('novo');
      expect(notificador.avisos).toEqual([]);
    });

    it('a mudança que não vale na gravação (outra ação no meio) desfaz a transação e não avisa', async () => {
      gravar();
      pedidos.aoGravar = () => {
        pedidos.pedidos[0] = { ...pedidos.pedidos[0], status: 'confirmado' };
      };

      await cancelarJob.executar(ANA, 'pedido-1');

      expect(unidade.desfeitas).toBe(1);
      expect(pedidoGravado().status).toBe('confirmado');
      expect(notificador.avisos).toEqual([]);
      expect(mensagens.mensagens).toEqual([]);
    });

    it('erro inesperado na gravação é lançado, para o BullMQ repetir o job (RNF02)', async () => {
      gravar();
      pedidos.aoGravar = () => {
        throw new Error('banco fora');
      };

      await expect(cancelarJob.executar(ANA, 'pedido-1')).rejects.toThrow(
        'banco fora',
      );
    });
  });

  describe('concorrência com o lojista e o cliente (seção 5.7)', () => {
    let avancar: AvancarStatusPedido;
    let recusar: RecusarPedido;
    let cancelarCliente: CancelarPedidoCliente;

    beforeEach(() => {
      const mudanca = new MudancaNoPainel(
        pedidos,
        relogio,
        notificador,
        pagamentos,
        unidade,
        agendador,
        mensagens,
        cupons.servico,
      );
      avancar = new AvancarStatusPedido(
        {
          obter: () =>
            Promise.resolve({
              tempoEstimadoEntregaMinutos: 50,
              tempoEstimadoRetiradaMinutos: 20,
            } as never),
        },
        mudanca,
        new GerirEntregadores(new RepositorioEntregadoresMemoria()),
      );
      recusar = new RecusarPedido(mudanca);
      const resolucao = new ResolucaoTenantMemoria();
      resolucao.cadastrar('lanche-ana', ANA);
      cancelarCliente = new CancelarPedidoCliente(
        resolucao,
        pedidos,
        relogio,
        notificador,
        pagamentos,
        unidade,
        agendador,
        mensagens,
        cupons.servico,
      );
    });

    const acoes: [string, () => Promise<unknown>, string][] = [
      [
        'confirmar',
        () => avancar.executar(ANA, 'pedido-1', 'confirmado'),
        'confirmado',
      ],
      [
        'recusar',
        () => recusar.executar(ANA, 'pedido-1', 'Acabou o pão.'),
        'recusado',
      ],
      [
        'o cliente cancelar',
        () => cancelarCliente.executar('lanche-ana', TOKEN),
        'cancelado',
      ],
    ];

    it.each(acoes)(
      '%s antes do job: o job não cancela',
      async (_acao, executar, status) => {
        gravar();
        await executar();

        await cancelarJob.executar(ANA, 'pedido-1');

        expect(pedidoGravado().status).toBe(status);
        expect(pedidoGravado().origemCancelamento).not.toBe('falta_resposta');
        expect(notificador.canceladosAutomaticamente).toEqual([]);
      },
    );

    it.each(acoes)(
      'o job antes de %s: a ação é recusada, porque o pedido saiu de novo',
      async (_acao, executar) => {
        gravar();
        await cancelarJob.executar(ANA, 'pedido-1');

        const erro = await executar().catch((e: unknown) => e);

        expect(erro).toBeInstanceOf(ErroAplicacao);
        expect((erro as ErroAplicacao).codigo).toBe(
          'TRANSICAO_STATUS_INVALIDA',
        );
        expect(pedidoGravado().origemCancelamento).toBe('falta_resposta');
        expect(mensagens.mensagens).toHaveLength(1);
      },
    );
  });

  describe('job varrer-pedidos-novos (agendamento perdido)', () => {
    it('pede o cancelamento de cada novo vencido, de qualquer loja, com o tenantId do próprio pedido', async () => {
      const cancelamentos = new AgendadorCancelamentoMemoria();
      gravar({ id: 'p-ana', numero: 3 });
      gravar({ id: 'p-beto', numero: 4 }, BETO);
      gravar({
        id: 'p-cedo',
        limiteAceiteEm: new Date('2026-11-20T22:16:00.000Z'),
      });
      gravar({ id: 'p-confirmado', status: 'confirmado' });
      gravar({
        id: 'p-antigo',
        limiteAceiteEm: null,
        prazoAceiteMinutos: null,
      });

      await new VarrerPedidosNovos({
        pedidos,
        agendador: cancelamentos,
        relogio,
      }).executar();

      expect(cancelamentos.cancelamentos).toEqual([
        {
          tenantId: ANA,
          pedidoId: 'p-ana',
          limiteAceiteEm: LIMITE,
          numeroPedido: 3,
        },
        {
          tenantId: BETO,
          pedidoId: 'p-beto',
          limiteAceiteEm: LIMITE,
          numeroPedido: 4,
        },
      ]);
    });

    it('a varredura seguida do job cancela o pedido cujo agendamento se perdeu', async () => {
      const cancelamentos = new AgendadorCancelamentoMemoria();
      gravar();

      await new VarrerPedidosNovos({
        pedidos,
        agendador: cancelamentos,
        relogio,
      }).executar();
      for (const { tenantId, pedidoId } of cancelamentos.cancelamentos) {
        await cancelarJob.executar(tenantId, pedidoId);
      }

      expect(pedidoGravado().status).toBe('cancelado');
    });
  });
});
