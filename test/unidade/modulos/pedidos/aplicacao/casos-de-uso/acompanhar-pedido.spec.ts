import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import type { TenantId } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { CancelarPedidoCliente } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/cancelar-pedido-cliente.caso-de-uso';
import { ObterPedidoAcompanhamento } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/obter-pedido-acompanhamento.caso-de-uso';
import type { Pedido } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import { CuponsEmMemoria } from '../../../../../apoio/cupons-em-memoria';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import {
  NotificadorPedidosMemoria,
  RepositorioPedidosMemoria,
} from '../../../../../apoio/pedidos-em-memoria';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { AgendadorMensagensMemoria } from '../../../../../apoio/agendador-mensagens.memoria';
import { AgendadorPixMemoria } from '../../../../../apoio/agendador-pix.memoria';
import { RepositorioPagamentosMemoria } from '../../../../../apoio/repositorio-pagamentos.memoria';
import { UnidadeTrabalhoFalsa } from '../../../../../apoio/unidade-trabalho.falsa';
import { ResolucaoTenantMemoria } from '../../../../../apoio/resolucao-tenant.memoria';

const CRIADO_EM = new Date('2026-11-20T22:00:00.000Z');
const AGORA = new Date('2026-11-20T22:05:00.000Z');
const TOKEN = 'T'.repeat(43);

async function erroDe(promessa: Promise<unknown>): Promise<ErroAplicacao> {
  const erro: unknown = await promessa.catch((e: unknown) => e);
  expect(erro).toBeInstanceOf(ErroAplicacao);
  return erro as ErroAplicacao;
}

describe('acompanhamento e cancelamento pelo cliente (RF17, RF19)', () => {
  let resolucao: ResolucaoTenantMemoria;
  let pedidos: RepositorioPedidosMemoria;
  let notificador: NotificadorPedidosMemoria;
  let obter: ObterPedidoAcompanhamento;
  let cancelar: CancelarPedidoCliente;
  let ana: TenantId;
  let beto: TenantId;
  let pagamentos: RepositorioPagamentosMemoria;
  let unidade: UnidadeTrabalhoFalsa;
  let agendador: AgendadorPixMemoria;
  let mensagens: AgendadorMensagensMemoria;

  /** O pagamento PIX pendente do pedido-1, gravado na loja `tenantId`. */
  async function pagamentoPendente(tenantId: TenantId): Promise<void> {
    await pagamentos.inserir(tenantId, {
      pedidoId: 'pedido-1',
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      idExterno: '555',
      copiaECola: 'copia-e-cola',
      expiraEm: new Date('2026-11-20T22:15:00.000Z'),
      valor: 1500,
    });
  }
  const PIX_AGUARDANDO: Partial<Pedido> = {
    status: 'aguardando_pagamento',
    formaPagamento: 'pix',
    historicoStatus: [{ status: 'aguardando_pagamento', em: CRIADO_EM }],
  };

  function gravar(tenantId: TenantId, campos: Partial<Pedido> = {}): void {
    pedidos.pedidos.push({
      ...pedidoDeTeste({
        tokenAcompanhamento: TOKEN,
        historicoStatus: [{ status: 'novo', em: CRIADO_EM }],
        ...campos,
      }),
      tenantId,
    });
  }

  let cupons: CuponsEmMemoria;
  beforeEach(() => {
    cupons = new CuponsEmMemoria();
    resolucao = new ResolucaoTenantMemoria();
    ana = resolucao.cadastrar('lanche-ana', 'aaaaaaaaaaaaaaaaaaaaaaaa');
    beto = resolucao.cadastrar('lanche-beto', 'bbbbbbbbbbbbbbbbbbbbbbbb');
    pagamentos = new RepositorioPagamentosMemoria();
    pedidos = new RepositorioPedidosMemoria();
    notificador = new NotificadorPedidosMemoria();
    unidade = new UnidadeTrabalhoFalsa();
    agendador = new AgendadorPixMemoria();
    mensagens = new AgendadorMensagensMemoria();
    obter = new ObterPedidoAcompanhamento(resolucao, pedidos, pagamentos);
    cancelar = new CancelarPedidoCliente(
      resolucao,
      pedidos,
      new RelogioFixo(AGORA),
      notificador,
      pagamentos,
      unidade,
      agendador,
      mensagens,
      cupons.servico,
    );
  });

  describe('ObterPedidoAcompanhamento', () => {
    it('RF17: o pedido da loja do slug, como o cliente o vê', async () => {
      gravar(ana, { previsaoEm: new Date('2026-11-20T22:40:00.000Z') });

      expect(await obter.executar('lanche-ana', TOKEN)).toMatchObject({
        numero: 12,
        status: 'novo',
        tokenAcompanhamento: TOKEN,
        previsaoEm: '2026-11-20T22:40:00.000Z',
        podeCancelar: true,
      });
    });

    it('RF06: aguardando o pagamento PIX pendente, com o Copia e Cola e a validade', async () => {
      gravar(ana, PIX_AGUARDANDO);
      await pagamentoPendente(ana);

      expect((await obter.executar('lanche-ana', TOKEN)).pix).toEqual({
        copiaECola: 'copia-e-cola',
        expiraEm: '2026-11-20T22:15:00.000Z',
      });
    });

    it('RNF14: o pagamento de outra loja não aparece no pedido', async () => {
      gravar(ana, PIX_AGUARDANDO);
      await pagamentoPendente(beto);

      expect((await obter.executar('lanche-ana', TOKEN)).pix).toBeNull();
    });

    it('RNF14: o token de outra loja é PEDIDO_NAO_ENCONTRADO', async () => {
      gravar(ana);

      const erro = await erroDe(obter.executar('lanche-beto', TOKEN));

      expect(erro.codigo).toBe('PEDIDO_NAO_ENCONTRADO');
      expect(erro.message).toBe('Pedido não encontrado.');
    });

    it('slug sem loja: LOJA_NAO_ENCONTRADA', async () => {
      expect((await erroDe(obter.executar('sem-loja', TOKEN))).codigo).toBe(
        'LOJA_NAO_ENCONTRADA',
      );
    });
  });

  describe('CancelarPedidoCliente', () => {
    it('seção 5.5: o cancelamento pelo cliente devolve o uso do cupom, dentro da unidade de trabalho', async () => {
      const cupom = await cupons.reservado(ana, pedidoDeTeste());
      gravar(ana, { cupom });
      const durante: boolean[] = [];
      const devolver = cupons.servico.devolver.bind(cupons.servico);
      cupons.servico.devolver = (...args) => {
        durante.push(unidade.emAndamento);
        return devolver(...args);
      };

      await cancelar.executar('lanche-ana', TOKEN);

      expect(durante).toEqual([true]);
      expect(await cupons.usosRealizados(ana, cupom.cupomId)).toBe(0);
      expect(cupons.usos.usos).toEqual([]);
    });

    it('RF19: no novo grava cancelado, o registro e o motivo fixo, e avisa uma vez', async () => {
      gravar(ana);

      const resposta = await cancelar.executar('lanche-ana', TOKEN);

      expect(resposta).toMatchObject({
        status: 'cancelado',
        motivoCancelamento: 'Cancelado pelo cliente.',
        podeCancelar: false,
      });
      expect(pedidos.pedidos[0]).toMatchObject({
        status: 'cancelado',
        motivoCancelamento: 'Cancelado pelo cliente.',
        origemCancelamento: 'cliente',
        canceladoEm: AGORA,
        historicoStatus: [
          { status: 'novo', em: CRIADO_EM },
          { status: 'cancelado', em: AGORA },
        ],
      });
      expect(notificador.atualizados).toEqual([
        expect.objectContaining({ id: 'pedido-1', status: 'cancelado' }),
      ]);
      expect(notificador.lojasAvisadas).toEqual([ana]);
      expect(notificador.pagamentosAvisados).toEqual([null]);
      expect(notificador.recebidos).toEqual([]);
    });

    it('RF19, seção 11.18: aguardando o PIX, o pedido e o pagamento são cancelados na mesma transação e o aviso leva o pagamento cancelado', async () => {
      gravar(ana, PIX_AGUARDANDO);
      await pagamentoPendente(ana);
      const durante: boolean[] = [];
      pedidos.aoGravar = () => durante.push(unidade.emAndamento);
      pagamentos.aoGravar = () => durante.push(unidade.emAndamento);
      notificador.aoAvisar = () => durante.push(unidade.emAndamento);

      const resposta = await cancelar.executar('lanche-ana', TOKEN);

      expect(resposta).toMatchObject({ status: 'cancelado', pix: null });
      expect(durante).toEqual([true, true, false]);
      expect(pagamentos.pagamentos[0].situacao).toBe('cancelado');
      expect(notificador.pagamentosAvisados).toEqual([
        expect.objectContaining({
          pedidoId: 'pedido-1',
          situacao: 'cancelado',
        }),
      ]);
    });

    it('RF07: o cancelamento pelo cliente agenda a mensagem de cancelado', async () => {
      gravar(ana);

      await cancelar.executar('lanche-ana', TOKEN);

      expect(mensagens.mensagens).toEqual([
        {
          tenantId: ana,
          pedidoId: 'pedido-1',
          status: 'cancelado',
          numeroPedido: 12,
        },
      ]);
    });

    it('RF07: o cancelamento que não vale não agenda mensagem', async () => {
      gravar(ana, { status: 'em_preparo' });

      await erroDe(cancelar.executar('lanche-ana', TOKEN));

      expect(mensagens.mensagens).toEqual([]);
    });

    it('RF19, seção 5.4: PIX já pago (novo): o pedido é cancelado, o pagamento vai a estorno_pendente e o estorno é agendado', async () => {
      gravar(ana, { ...PIX_AGUARDANDO, status: 'novo' });
      await pagamentoPendente(ana);
      pagamentos.pagamentos[0] = {
        ...pagamentos.pagamentos[0],
        situacao: 'aprovado',
      };

      const resposta = await cancelar.executar('lanche-ana', TOKEN);

      expect(resposta.status).toBe('cancelado');
      expect(pagamentos.pagamentos[0].situacao).toBe('estorno_pendente');
      expect(agendador.estornos).toEqual([
        {
          tenantId: ana,
          pagamentoId: pagamentos.pagamentos[0].id,
          numeroPedido: 12,
        },
      ]);
      expect(notificador.pagamentosAvisados).toEqual([
        expect.objectContaining({ situacao: 'estorno_pendente' }),
      ]);
    });

    it('RF19: cancelar em aguardando_pagamento não agenda estorno', async () => {
      gravar(ana, PIX_AGUARDANDO);
      await pagamentoPendente(ana);

      await cancelar.executar('lanche-ana', TOKEN);

      expect(agendador.estornos).toEqual([]);
    });

    it('E3-7 b: cancelar em aguardando_pagamento agenda a reconsulta do pagamento, depois da transação', async () => {
      gravar(ana, PIX_AGUARDANDO);
      await pagamentoPendente(ana);
      const durante: boolean[] = [];
      agendador.aoAgendar = () => durante.push(unidade.emAndamento);

      await cancelar.executar('lanche-ana', TOKEN);

      expect(agendador.reconsultas).toEqual([
        {
          tenantId: ana,
          provedor: pagamentos.pagamentos[0].provedor,
          idExterno: pagamentos.pagamentos[0].idExterno,
          pagamentoId: pagamentos.pagamentos[0].id,
          numeroPedido: 12,
        },
      ]);
      expect(durante).toEqual([false]);
    });

    it('E3-7 b: cancelar um pedido já pago (novo) estorna e não agenda reconsulta', async () => {
      gravar(ana, { ...PIX_AGUARDANDO, status: 'novo' });
      await pagamentoPendente(ana);
      pagamentos.pagamentos[0] = {
        ...pagamentos.pagamentos[0],
        situacao: 'aprovado',
      };

      await cancelar.executar('lanche-ana', TOKEN);

      expect(agendador.reconsultas).toEqual([]);
    });

    it('E3-7 b: o pagamento foi aprovado no mesmo instante: nada é agendado', async () => {
      gravar(ana, PIX_AGUARDANDO);
      await pagamentoPendente(ana);
      pagamentos.aoGravar = () => {
        pagamentos.pagamentos[0] = {
          ...pagamentos.pagamentos[0],
          situacao: 'aprovado',
        };
      };

      await erroDe(cancelar.executar('lanche-ana', TOKEN));

      expect(agendador.reconsultas).toEqual([]);
    });

    it('RF19: o pagamento foi aprovado no mesmo instante: TRANSICAO_STATUS_INVALIDA, tudo desfeito e nenhum aviso', async () => {
      gravar(ana, PIX_AGUARDANDO);
      await pagamentoPendente(ana);
      pagamentos.aoGravar = () => {
        pagamentos.pagamentos[0] = {
          ...pagamentos.pagamentos[0],
          situacao: 'aprovado',
        };
      };

      const erro = await erroDe(cancelar.executar('lanche-ana', TOKEN));

      expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
      expect(unidade.desfeitas).toBe(1);
      expect(pagamentos.pagamentos[0].situacao).toBe('aprovado');
      expect(notificador.atualizados).toEqual([]);
    });

    it('RNF14: o pagamento de outra loja não é cancelado, e o pedido da loja também não', async () => {
      gravar(ana, PIX_AGUARDANDO);
      await pagamentoPendente(beto);

      const erro = await erroDe(cancelar.executar('lanche-ana', TOKEN));

      expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
      expect(unidade.desfeitas).toBe(1);
      expect(pagamentos.pagamentos[0].situacao).toBe('pendente');
      expect(notificador.atualizados).toEqual([]);
    });

    it('um erro que não é de cancelamento recusado chega a quem chamou', async () => {
      gravar(ana);
      pedidos.aoGravar = () => {
        throw new Error('banco fora');
      };

      await expect(cancelar.executar('lanche-ana', TOKEN)).rejects.toThrow(
        'banco fora',
      );
    });

    it('RF19: em confirmado responde TRANSICAO_STATUS_INVALIDA, sem gravar nem avisar', async () => {
      gravar(ana, { status: 'confirmado' });

      const erro = await erroDe(cancelar.executar('lanche-ana', TOKEN));

      expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
      expect(pedidos.pedidos[0].status).toBe('confirmado');
      expect(notificador.atualizados).toEqual([]);
    });

    it('seção 11.11: a loja confirmou entre a leitura e a gravação: TRANSICAO_STATUS_INVALIDA, sem aviso', async () => {
      gravar(ana);
      pedidos.aoGravar = () => {
        pedidos.pedidos[0] = { ...pedidos.pedidos[0], status: 'confirmado' };
      };

      const erro = await erroDe(cancelar.executar('lanche-ana', TOKEN));

      expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
      expect(erro.message).toBe(
        'O pedido já foi confirmado pela loja. Para cancelar, fale com a loja.',
      );
      expect(pedidos.pedidos[0].historicoStatus).toHaveLength(1);
      expect(notificador.atualizados).toEqual([]);
    });

    it('RNF14: o token de outra loja é PEDIDO_NAO_ENCONTRADO e o pedido não muda', async () => {
      gravar(ana);

      const erro = await erroDe(cancelar.executar('lanche-beto', TOKEN));

      expect(erro.codigo).toBe('PEDIDO_NAO_ENCONTRADO');
      expect(pedidos.pedidos[0].status).toBe('novo');
    });
  });
});
