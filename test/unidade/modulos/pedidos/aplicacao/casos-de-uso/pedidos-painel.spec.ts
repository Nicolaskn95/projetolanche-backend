import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../../../src/compartilhado/tenant/tenant-id';
import type {
  LojaParaPedido,
  LojasParaPedido,
} from '../../../../../../src/modulos/lojas/aplicacao/portas/lojas-para-pedido.porta';
import { AvancarStatusPedido } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/avancar-status-pedido.caso-de-uso';
import { GerirEntregadores } from '../../../../../../src/modulos/entregadores/aplicacao/casos-de-uso/gerir-entregadores.caso-de-uso';
import { CancelarPedidoLoja } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/cancelar-pedido-loja.caso-de-uso';
import { ListarPedidosPainel } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/listar-pedidos-painel.caso-de-uso';
import { RecusarPedido } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/recusar-pedido.caso-de-uso';
import { MudancaNoPainel } from '../../../../../../src/modulos/pedidos/aplicacao/mudanca-no-painel';
import type { Pedido } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import { CuponsEmMemoria } from '../../../../../apoio/cupons-em-memoria';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import {
  NotificadorPedidosMemoria,
  RepositorioPedidosMemoria,
} from '../../../../../apoio/pedidos-em-memoria';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { RepositorioEntregadoresMemoria } from '../../../../../apoio/repositorio-entregadores.memoria';
import { AgendadorMensagensMemoria } from '../../../../../apoio/agendador-mensagens.memoria';
import { AgendadorPixMemoria } from '../../../../../apoio/agendador-pix.memoria';
import { UnidadeTrabalhoFalsa } from '../../../../../apoio/unidade-trabalho.falsa';
import { RepositorioPagamentosMemoria } from '../../../../../apoio/repositorio-pagamentos.memoria';

const CRIADO_EM = new Date('2026-11-20T22:00:00.000Z');
const AGORA = new Date('2026-11-20T22:05:00.000Z');
const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

async function erroDe(promessa: Promise<unknown>): Promise<ErroAplicacao> {
  const erro: unknown = await promessa.catch((e: unknown) => e);
  expect(erro).toBeInstanceOf(ErroAplicacao);
  return erro as ErroAplicacao;
}

describe('pedidos no painel (RF09, RF17, RF26)', () => {
  let pedidos: RepositorioPedidosMemoria;
  let notificador: NotificadorPedidosMemoria;
  let loja: LojaParaPedido;
  let lojasConsultadas: TenantId[];
  let listar: ListarPedidosPainel;
  let avancar: AvancarStatusPedido;
  let entregadores: RepositorioEntregadoresMemoria;
  let recusar: RecusarPedido;
  let cancelar: CancelarPedidoLoja;

  let pagamentos: RepositorioPagamentosMemoria;
  let agendador: AgendadorPixMemoria;
  let mensagens: AgendadorMensagensMemoria;
  let unidade: UnidadeTrabalhoFalsa;

  /** Pedido PIX já pago (o que B24 grava): `novo` com o pagamento `aprovado` na loja `tenantId`. */
  async function gravarPixPago(id: string, tenantId = ANA): Promise<void> {
    gravar({ id, formaPagamento: 'pix' });
    await pagamentos.inserir(tenantId, {
      pedidoId: id,
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      idExterno: `pix-${id}`,
      copiaECola: 'copia-e-cola',
      expiraEm: new Date('2026-11-20T22:15:00.000Z'),
      valor: 1500,
    });
    pagamentos.pagamentos = pagamentos.pagamentos.map((p) =>
      p.pedidoId === id ? { ...p, situacao: 'aprovado' } : p,
    );
  }

  function gravar(campos: Partial<Pedido> = {}, tenantId = ANA): void {
    pedidos.pedidos.push({
      ...pedidoDeTeste({
        historicoStatus: [{ status: 'novo', em: CRIADO_EM }],
        ...campos,
      }),
      tenantId,
    });
  }

  let cupons: CuponsEmMemoria;
  beforeEach(() => {
    cupons = new CuponsEmMemoria();
    pedidos = new RepositorioPedidosMemoria();
    notificador = new NotificadorPedidosMemoria();
    pagamentos = new RepositorioPagamentosMemoria();
    agendador = new AgendadorPixMemoria();
    mensagens = new AgendadorMensagensMemoria();
    unidade = new UnidadeTrabalhoFalsa();
    loja = {
      nome: 'Lanche Ana',
      slug: 'ana',
      indisponibilidade: null,
      pedidoMinimo: 0,
      prazoAceiteMinutos: 15,
      tempoEstimadoEntregaMinutos: 50,
      tempoEstimadoRetiradaMinutos: 20,
    };
    lojasConsultadas = [];
    const lojas: Pick<LojasParaPedido, 'obter'> = {
      obter: (tenantId) => {
        lojasConsultadas.push(tenantId);
        return Promise.resolve(loja);
      },
    };
    const relogio = new RelogioFixo(AGORA);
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
    listar = new ListarPedidosPainel(pedidos, relogio, pagamentos);
    entregadores = new RepositorioEntregadoresMemoria();
    avancar = new AvancarStatusPedido(
      lojas,
      mudanca,
      new GerirEntregadores(entregadores),
    );
    recusar = new RecusarPedido(mudanca);
    cancelar = new CancelarPedidoLoja(mudanca);
  });

  describe('ListarPedidosPainel', () => {
    it('E2-3: em andamento e concluídos desde 00:00 de São Paulo, por criadoEm, só da loja', async () => {
      gravar({ id: 'p-3', criadoEm: new Date('2026-11-20T21:00:00.000Z') });
      gravar({
        id: 'p-1',
        status: 'concluido',
        concluidoEm: new Date('2026-11-20T03:00:00.000Z'),
        criadoEm: new Date('2026-11-20T02:00:00.000Z'),
      });
      gravar({
        id: 'ontem',
        status: 'concluido',
        concluidoEm: new Date('2026-11-20T02:59:00.000Z'),
      });
      gravar({ id: 'p-2', status: 'em_preparo', criadoEm: CRIADO_EM });
      gravar({ id: 'cancelado', status: 'cancelado' });
      gravar({ id: 'de-beto' }, BETO);

      const { pedidos: lista } = await listar.executar(ANA);

      expect(lista.map((p) => p.id)).toEqual(['p-1', 'p-3', 'p-2']);
      expect(lista[2]).toMatchObject({
        status: 'em_preparo',
        criadoEm: CRIADO_EM.toISOString(),
        acoes: {
          proximoStatus: 'pronto_para_retirada',
          podeRecusar: false,
          podeCancelar: true,
        },
      });
    });
  });

  describe('pagamento PIX no painel (RF10, seção 11.16)', () => {
    it('a lista traz a situação do PIX de cada pedido PIX e null nos demais', async () => {
      await gravarPixPago('pedido-pix');
      gravar({ id: 'pedido-cartao' });

      const { pedidos: lista } = await listar.executar(ANA);

      expect(lista.map(({ id, pagamento }) => [id, pagamento.pix])).toEqual([
        ['pedido-pix', { provedor: 'mercado_pago', situacao: 'aprovado' }],
        ['pedido-cartao', null],
      ]);
    });

    it('RNF14: pagamento de outra loja com o mesmo pedidoId não aparece', async () => {
      await gravarPixPago('pedido-pix', tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb'));

      const { pedidos: lista } = await listar.executar(ANA);

      expect(lista[0].pagamento.pix).toBeNull();
    });

    it('a mudança de status devolve e avisa com a situação do PIX', async () => {
      await gravarPixPago('pedido-pix');

      const resposta = await avancar.executar(ANA, 'pedido-pix', 'confirmado');

      expect(resposta.pagamento.pix).toEqual({
        provedor: 'mercado_pago',
        situacao: 'aprovado',
      });
      expect(notificador.pagamentosAvisados).toEqual([
        expect.objectContaining({ situacao: 'aprovado' }),
      ]);
    });
  });

  describe('AvancarStatusPedido', () => {
    it('RF17 e E2-2: confirmar grava a previsão com o tempo da loja lido agora e avisa uma vez', async () => {
      gravar({ tipo: 'delivery' });

      const resposta = await avancar.executar(ANA, 'pedido-1', 'confirmado');

      expect(resposta).toMatchObject({
        id: 'pedido-1',
        status: 'confirmado',
        acoes: {
          proximoStatus: 'em_preparo',
          podeRecusar: false,
          podeCancelar: true,
        },
      });
      expect(lojasConsultadas).toEqual([ANA]);
      expect(pedidos.pedidos[0]).toMatchObject({
        status: 'confirmado',
        previsaoEm: new Date('2026-11-20T22:55:00.000Z'),
        historicoStatus: [
          { status: 'novo', em: CRIADO_EM },
          { status: 'confirmado', em: AGORA },
        ],
      });
      expect(notificador.atualizados).toEqual([
        expect.objectContaining({ id: 'pedido-1', status: 'confirmado' }),
      ]);
      expect(notificador.lojasAvisadas).toEqual([ANA]);
    });

    it.each([
      ['confirmado', 'novo'],
      ['em_preparo', 'confirmado'],
      ['saiu_para_entrega', 'em_preparo'],
    ] as const)(
      'RF07: avançar para %s agenda a mensagem desse status',
      async (destino, de) => {
        gravar({ tipo: 'delivery', status: de });

        await avancar.executar(ANA, 'pedido-1', destino);

        expect(mensagens.mensagens).toEqual([
          {
            tenantId: ANA,
            pedidoId: 'pedido-1',
            status: destino,
            numeroPedido: 12,
          },
        ]);
      },
    );

    it('RF07: avançar para pronto_para_retirada agenda a mensagem', async () => {
      gravar({ tipo: 'retirada', status: 'em_preparo' });

      await avancar.executar(ANA, 'pedido-1', 'pronto_para_retirada');

      expect(mensagens.mensagens.map((m) => m.status)).toEqual([
        'pronto_para_retirada',
      ]);
    });

    it('seção 5.1: concluir não agenda mensagem', async () => {
      gravar({ tipo: 'retirada', status: 'pronto_para_retirada' });

      await avancar.executar(ANA, 'pedido-1', 'concluido');

      expect(mensagens.mensagens).toEqual([]);
    });

    it('RF07: transição inválida não agenda mensagem', async () => {
      gravar();

      await erroDe(avancar.executar(ANA, 'pedido-1', 'concluido'));

      expect(mensagens.mensagens).toEqual([]);
    });

    describe('despacho com entregador (RF28, seção 11.25)', () => {
      const BETO_LOJA = BETO;

      async function cadastrar(tenantId = ANA, ativo = true) {
        const entregador = await entregadores.inserir(tenantId, {
          nome: 'Zé Moto',
          whatsapp: '11955554444',
        });
        if (!ativo)
          await entregadores.alterarAtivo(tenantId, entregador.id, ativo);
        return entregador;
      }

      it('grava a cópia no pedido, devolve { id, nome } e agenda a mensagem ao entregador depois da do cliente', async () => {
        gravar({ status: 'em_preparo', tipo: 'delivery' });
        const zeh = await cadastrar();

        const resposta = await avancar.executar(
          ANA,
          'pedido-1',
          'saiu_para_entrega',
          zeh.id,
        );

        expect(resposta.entregador).toEqual({ id: zeh.id, nome: 'Zé Moto' });
        expect(pedidos.pedidos[0].entregador).toEqual({
          entregadorId: zeh.id,
          nome: 'Zé Moto',
          whatsapp: '11955554444',
        });
        expect(notificador.atualizados[0].entregador).toEqual(
          pedidos.pedidos[0].entregador,
        );
        expect(mensagens.mensagensEntregador).toEqual([
          { tenantId: ANA, pedidoId: 'pedido-1', numeroPedido: 12 },
        ]);
        expect(mensagens.mensagens.map((m) => m.status)).toEqual([
          'saiu_para_entrega',
        ]);
      });

      it('desativar o entregador depois não muda o pedido nem a cópia', async () => {
        gravar({ status: 'em_preparo', tipo: 'delivery' });
        const zeh = await cadastrar();
        await avancar.executar(ANA, 'pedido-1', 'saiu_para_entrega', zeh.id);
        const antes = pedidos.pedidos[0];

        await entregadores.alterarAtivo(ANA, zeh.id, false);

        expect(pedidos.pedidos[0]).toBe(antes);
        expect((await listar.executar(ANA)).pedidos[0].entregador).toEqual({
          id: zeh.id,
          nome: 'Zé Moto',
        });
      });

      it('entregador inexistente: ENTREGADOR_NAO_ENCONTRADO, sem gravar, avisar nem agendar', async () => {
        gravar({ status: 'em_preparo', tipo: 'delivery' });

        const erro = await erroDe(
          avancar.executar(ANA, 'pedido-1', 'saiu_para_entrega', 'nenhum'),
        );

        expect(erro.codigo).toBe('ENTREGADOR_NAO_ENCONTRADO');
        expect(pedidos.pedidos[0].status).toBe('em_preparo');
        expect(notificador.atualizados).toEqual([]);
        expect(mensagens.mensagens).toEqual([]);
        expect(mensagens.mensagensEntregador).toEqual([]);
      });

      it('RNF14: entregador de outra loja é ENTREGADOR_NAO_ENCONTRADO', async () => {
        gravar({ status: 'em_preparo', tipo: 'delivery' });
        const deBeto = await cadastrar(BETO_LOJA);

        const erro = await erroDe(
          avancar.executar(ANA, 'pedido-1', 'saiu_para_entrega', deBeto.id),
        );

        expect(erro.codigo).toBe('ENTREGADOR_NAO_ENCONTRADO');
        expect(pedidos.pedidos[0].status).toBe('em_preparo');
      });

      it('entregador desativado: ENTREGADOR_INATIVO com a mensagem do contrato, sem mudar o pedido nem agendar', async () => {
        gravar({ status: 'em_preparo', tipo: 'delivery' });
        const inativo = await cadastrar(ANA, false);

        const erro = await erroDe(
          avancar.executar(ANA, 'pedido-1', 'saiu_para_entrega', inativo.id),
        );

        expect(erro.codigo).toBe('ENTREGADOR_INATIVO');
        expect(erro.message).toBe(
          'Este entregador está desativado. Escolha outro.',
        );
        expect(pedidos.pedidos[0].status).toBe('em_preparo');
        expect(mensagens.mensagens).toEqual([]);
        expect(mensagens.mensagensEntregador).toEqual([]);
      });

      it('sem entregadorId, o despacho só agenda a mensagem ao cliente', async () => {
        gravar({ status: 'em_preparo', tipo: 'delivery' });

        const resposta = await avancar.executar(
          ANA,
          'pedido-1',
          'saiu_para_entrega',
        );

        expect(resposta.entregador).toBeNull();
        expect(pedidos.pedidos[0].entregador).toBeNull();
        expect(mensagens.mensagens).toHaveLength(1);
        expect(mensagens.mensagensEntregador).toEqual([]);
      });
    });

    it('RF28: as conferências do pedido vêm antes do entregador (transição inválida primeiro)', async () => {
      gravar({ status: 'em_preparo', tipo: 'retirada' });

      const erro = await erroDe(
        avancar.executar(ANA, 'pedido-1', 'saiu_para_entrega', 'entregador-1'),
      );

      expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
    });

    it('RF28: entregadorId null despacha sem entregador, e o pedido sai com entregador null', async () => {
      gravar({ status: 'em_preparo', tipo: 'delivery' });

      const resposta = await avancar.executar(
        ANA,
        'pedido-1',
        'saiu_para_entrega',
        null,
      );

      expect(resposta).toMatchObject({
        status: 'saiu_para_entrega',
        entregador: null,
      });
    });

    it('transição fora da seção 5.1: TRANSICAO_STATUS_INVALIDA com o status atual, sem gravar nem avisar', async () => {
      gravar({ status: 'em_preparo', tipo: 'retirada' });

      const erro = await erroDe(
        avancar.executar(ANA, 'pedido-1', 'saiu_para_entrega'),
      );

      expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
      expect(erro.message).toBe(
        'Esta mudança não é permitida: o pedido está em Em Preparo.',
      );
      expect(pedidos.pedidos[0].historicoStatus).toHaveLength(1);
      expect(notificador.atualizados).toEqual([]);
    });

    it('seção 11.11: outra requisição confirmou entre a leitura e a gravação: TRANSICAO_STATUS_INVALIDA com o status novo', async () => {
      gravar();
      pedidos.aoGravar = () => {
        pedidos.pedidos[0] = { ...pedidos.pedidos[0], status: 'confirmado' };
      };

      const erro = await erroDe(
        avancar.executar(ANA, 'pedido-1', 'confirmado'),
      );

      expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
      expect(erro.message).toBe(
        'Esta mudança não é permitida: o pedido está em Confirmado.',
      );
      expect(pedidos.pedidos[0].historicoStatus).toHaveLength(1);
      expect(notificador.atualizados).toEqual([]);
    });

    it('o pedido sumiu entre a leitura e a gravação: PEDIDO_NAO_ENCONTRADO', async () => {
      gravar();
      pedidos.aoGravar = () => {
        pedidos.pedidos = [];
      };

      const erro = await erroDe(
        avancar.executar(ANA, 'pedido-1', 'confirmado'),
      );

      expect(erro.codigo).toBe('PEDIDO_NAO_ENCONTRADO');
    });

    it('RNF14: pedido de outra loja é PEDIDO_NAO_ENCONTRADO e não muda', async () => {
      gravar({}, BETO);

      const erro = await erroDe(
        avancar.executar(ANA, 'pedido-1', 'confirmado'),
      );

      expect(erro.codigo).toBe('PEDIDO_NAO_ENCONTRADO');
      expect(erro.message).toBe('Pedido não encontrado.');
      expect(pedidos.pedidos[0].status).toBe('novo');
    });
  });

  describe('devolução do uso do cupom (seção 5.5, seção 11.29)', () => {
    async function gravarComCupom(campos: Partial<Pedido> = {}) {
      const pedido = pedidoDeTeste(campos);
      const cupom = await cupons.reservado(ANA, pedido);
      gravar({ ...campos, cupom });
      return cupom.cupomId;
    }

    it('recusar devolve o uso, dentro da unidade de trabalho, e repetir não devolve de novo', async () => {
      const cupomId = await gravarComCupom();
      await cupons.cupons.somarUso(ANA, cupomId); // outro pedido com o mesmo cupom
      const durante: boolean[] = [];
      const devolver = cupons.servico.devolver.bind(cupons.servico);
      cupons.servico.devolver = (...args) => {
        durante.push(unidade.emAndamento);
        return devolver(...args);
      };

      await recusar.executar(ANA, 'pedido-1', 'Acabou o pão.');
      await erroDe(recusar.executar(ANA, 'pedido-1', 'Acabou o pão.'));

      expect(durante).toEqual([true]);
      expect(await cupons.usosRealizados(ANA, cupomId)).toBe(1);
      expect(cupons.usos.usos).toEqual([]);
    });

    it('cancelar pelo lojista devolve o uso', async () => {
      const cupomId = await gravarComCupom({ status: 'confirmado' });

      await cancelar.executar(ANA, 'pedido-1', 'Sem gás.');

      expect(await cupons.usosRealizados(ANA, cupomId)).toBe(0);
    });

    it('concluir não devolve: o uso fica (aceite do RF27)', async () => {
      const cupomId = await gravarComCupom({ status: 'pronto_para_retirada' });

      await avancar.executar(ANA, 'pedido-1', 'concluido');

      expect(await cupons.usosRealizados(ANA, cupomId)).toBe(1);
      expect(cupons.usos.usos).toHaveLength(1);
    });

    it('cupom excluído depois do pedido: o cancelamento muda o status sem erro', async () => {
      const cupomId = await gravarComCupom({ status: 'confirmado' });
      await cupons.cupons.excluir(ANA, cupomId);
      await cupons.usos.removerDoCupom(ANA, cupomId);

      expect(
        await cancelar.executar(ANA, 'pedido-1', 'Sem gás.'),
      ).toMatchObject({ status: 'cancelado' });
    });
  });

  describe('RecusarPedido e CancelarPedidoLoja (RF26)', () => {
    it('recusar um novo grava recusado e o motivo; sai do Kanban', async () => {
      gravar();

      const resposta = await recusar.executar(ANA, 'pedido-1', 'Acabou o pão.');

      expect(resposta).toMatchObject({
        status: 'recusado',
        acoes: { proximoStatus: null, podeRecusar: false, podeCancelar: false },
      });
      expect(pedidos.pedidos[0]).toMatchObject({
        status: 'recusado',
        motivoCancelamento: 'Acabou o pão.',
        origemCancelamento: null,
        canceladoEm: null,
      });
      expect(notificador.atualizados).toHaveLength(1);
      expect((await listar.executar(ANA)).pedidos).toEqual([]);
    });

    it('RF07: recusar agenda a mensagem de recusado', async () => {
      gravar();

      await recusar.executar(ANA, 'pedido-1', 'Acabou o pão.');

      expect(mensagens.mensagens.map((m) => m.status)).toEqual(['recusado']);
    });

    it('RF07: cancelar um confirmado agenda a mensagem de cancelado', async () => {
      gravar({ status: 'confirmado' });

      await cancelar.executar(ANA, 'pedido-1', 'Sem gás.');

      expect(mensagens.mensagens.map((m) => m.status)).toEqual(['cancelado']);
    });

    describe('aviso ao motoboy no cancelamento (RF28 ampliado)', () => {
      const COM_ENTREGADOR = {
        entregador: {
          entregadorId: 'e-1',
          nome: 'Zé Moto',
          whatsapp: '11955554444',
        },
      };

      it('saiu_para_entrega com entregador: agenda o aviso ao motoboy além da mensagem ao cliente', async () => {
        gravar({ status: 'saiu_para_entrega', ...COM_ENTREGADOR });

        await cancelar.executar(ANA, 'pedido-1', 'Moto quebrou.');

        expect(mensagens.avisosCancelamentoEntregador).toEqual([
          { tenantId: ANA, pedidoId: 'pedido-1', numeroPedido: 12 },
        ]);
        expect(mensagens.mensagens.map((m) => m.status)).toEqual(['cancelado']);
      });

      it('saiu_para_entrega sem entregador: só o cliente é avisado', async () => {
        gravar({ status: 'saiu_para_entrega' });

        await cancelar.executar(ANA, 'pedido-1', 'Moto quebrou.');

        expect(mensagens.avisosCancelamentoEntregador).toEqual([]);
        expect(mensagens.mensagens.map((m) => m.status)).toEqual(['cancelado']);
      });

      it.each(['confirmado', 'em_preparo'] as const)(
        'cancelar em %s não avisa o motoboy',
        async (status) => {
          gravar({ status, ...COM_ENTREGADOR });

          await cancelar.executar(ANA, 'pedido-1', 'Sem gás.');

          expect(mensagens.avisosCancelamentoEntregador).toEqual([]);
        },
      );

      it('avançar para outro status não avisa o motoboy', async () => {
        gravar({ status: 'em_preparo', tipo: 'delivery', ...COM_ENTREGADOR });

        await avancar.executar(ANA, 'pedido-1', 'saiu_para_entrega', null);

        expect(mensagens.avisosCancelamentoEntregador).toEqual([]);
      });
    });

    it('E2-4: cancelar no novo é TRANSICAO_STATUS_INVALIDA', async () => {
      gravar();

      const erro = await erroDe(cancelar.executar(ANA, 'pedido-1', 'Motivo.'));

      expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
      expect(pedidos.pedidos[0].status).toBe('novo');
    });

    it('cancelar um confirmado grava cancelado e o motivo', async () => {
      gravar({ status: 'confirmado' });

      expect(
        await cancelar.executar(ANA, 'pedido-1', 'Sem entregador.'),
      ).toMatchObject({ status: 'cancelado' });
      expect(pedidos.pedidos[0]).toMatchObject({
        status: 'cancelado',
        motivoCancelamento: 'Sem entregador.',
        origemCancelamento: 'lojista',
      });
      expect(pedidos.pedidos[0].canceladoEm).toBeInstanceOf(Date);
    });

    describe('pedido PIX pago (RF26, seção 5.4, seção 11.19)', () => {
      it('recusar: o pagamento vai a estorno_pendente na mesma transação, o estorno é agendado depois e a resposta traz a situação', async () => {
        await gravarPixPago('pedido-1');
        const durante: boolean[] = [];
        pedidos.aoGravar = () => durante.push(unidade.emAndamento);
        pagamentos.aoGravar = () => durante.push(unidade.emAndamento);
        agendador.aoAgendar = () => durante.push(unidade.emAndamento);

        const resposta = await recusar.executar(ANA, 'pedido-1', 'Acabou.');

        expect(resposta).toMatchObject({
          status: 'recusado',
          pagamento: { pix: { situacao: 'estorno_pendente' } },
        });
        expect(durante).toEqual([true, true, false]);
        expect(pagamentos.pagamentos[0].situacao).toBe('estorno_pendente');
        expect(agendador.estornos).toEqual([
          {
            tenantId: ANA,
            pagamentoId: pagamentos.pagamentos[0].id,
            numeroPedido: pedidos.pedidos[0].numero,
          },
        ]);
        expect(notificador.pagamentosAvisados).toEqual([
          expect.objectContaining({ situacao: 'estorno_pendente' }),
        ]);
      });

      it('cancelar um confirmado pago faz o mesmo', async () => {
        await gravarPixPago('pedido-1');
        pedidos.pedidos[0] = { ...pedidos.pedidos[0], status: 'confirmado' };

        await cancelar.executar(ANA, 'pedido-1', 'Sem entregador.');

        expect(pagamentos.pagamentos[0].situacao).toBe('estorno_pendente');
        expect(agendador.estornos).toHaveLength(1);
      });

      it('o pagamento mudou no mesmo instante: TRANSICAO_STATUS_INVALIDA, tudo desfeito, sem estorno nem aviso', async () => {
        await gravarPixPago('pedido-1');
        pagamentos.aoGravar = () => {
          pagamentos.pagamentos[0] = {
            ...pagamentos.pagamentos[0],
            situacao: 'estornado',
          };
        };

        const erro = await erroDe(recusar.executar(ANA, 'pedido-1', 'Motivo.'));

        expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
        expect(unidade.desfeitas).toBe(1);
        expect(agendador.estornos).toEqual([]);
        expect(notificador.atualizados).toEqual([]);
      });

      it('pagamento que não está aprovado (já estornado): recusa falha sem tentar gravar o pagamento', async () => {
        await gravarPixPago('pedido-1');
        pagamentos.pagamentos[0] = {
          ...pagamentos.pagamentos[0],
          situacao: 'estornado',
        };
        let gravacoes = 0;
        pagamentos.aoGravar = () => (gravacoes += 1);

        const erro = await erroDe(recusar.executar(ANA, 'pedido-1', 'Motivo.'));

        expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
        expect(gravacoes).toBe(0);
        expect(agendador.estornos).toEqual([]);
      });

      it('RNF14: o pagamento de outra loja não é tocado e a recusa falha', async () => {
        await gravarPixPago('pedido-1', BETO);

        const erro = await erroDe(recusar.executar(ANA, 'pedido-1', 'Motivo.'));

        expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
        expect(pagamentos.pagamentos[0].situacao).toBe('aprovado');
        expect(agendador.estornos).toEqual([]);
      });

      it('Dinheiro e Cartão não pedem estorno', async () => {
        gravar();

        await recusar.executar(ANA, 'pedido-1', 'Motivo.');

        expect(agendador.estornos).toEqual([]);
        expect(pagamentos.pagamentos).toEqual([]);
      });
    });
  });
});
