import { Logger } from '@nestjs/common';

import {
  cargaPedidoPainelSchema,
  cargaPedidoPublicoSchema,
  eventoPedidoAtualizadoAcompanhamento,
  eventoPedidoAtualizadoPainel,
  eventoPedidoCanceladoAutomaticamente,
  eventoPedidoRecebido,
} from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { pedidoPainelDe } from '../../../../../../src/modulos/pedidos/aplicacao/pedido-painel';
import { pedidoPublicoDe } from '../../../../../../src/modulos/pedidos/aplicacao/pedido-publico';
import { NotificadorPedidosSocketio } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/notificador-pedidos.socketio';
import { EmissorTempoRealMemoria } from '../../../../../apoio/emissor-tempo-real.memoria';
import {
  pedidoDeTeste,
  ITEM_DE_TESTE,
  PAGAMENTO_PIX_DE_TESTE,
} from '../../../../../apoio/pedido-de-teste';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const PEDIDO = pedidoDeTeste({
  id: 'cccccccccccccccccccccccc',
  clienteId: 'dddddddddddddddddddddddd',
  itens: [{ ...ITEM_DE_TESTE, produtoId: 'eeeeeeeeeeeeeeeeeeeeeeee' }],
  tokenAcompanhamento: 'T'.repeat(43),
  historicoStatus: [
    { status: 'novo', em: new Date('2026-11-20T22:00:00.000Z') },
  ],
});

describe('NotificadorPedidosSocketio (RF09, RF17)', () => {
  let emissor: EmissorTempoRealMemoria;
  let notificador: NotificadorPedidosSocketio;
  let registro: RegistroFalso;

  beforeEach(() => {
    emissor = new EmissorTempoRealMemoria();
    notificador = new NotificadorPedidosSocketio(emissor);
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
  });

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  it('pedido recebido: pedido:recebido na sala da loja do /painel, com a carga do contrato', () => {
    notificador.pedidoRecebido(ANA, PEDIDO, null);

    expect(emissor.emitidos).toEqual([
      {
        namespace: '/painel',
        sala: 'loja:aaaaaaaaaaaaaaaaaaaaaaaa',
        nomeEvento: 'pedido:recebido',
        carga: { pedido: pedidoPainelDe(PEDIDO, null) },
      },
    ]);
    expect(eventoPedidoRecebido.carga.parse(emissor.emitidos[0].carga)).toEqual(
      emissor.emitidos[0].carga,
    );
  });

  it('RF38: cancelado automaticamente: pedido:cancelado_automaticamente só na sala da loja do /painel, com a carga do contrato', () => {
    const cancelado = {
      ...PEDIDO,
      status: 'cancelado' as const,
      origemCancelamento: 'falta_resposta' as const,
      canceladoEm: new Date('2026-11-20T22:15:00.000Z'),
      motivoCancelamento: 'A loja não confirmou seu pedido a tempo.',
    };

    notificador.pedidoCanceladoAutomaticamente(ANA, cancelado, null);

    expect(emissor.emitidos).toEqual([
      {
        namespace: '/painel',
        sala: 'loja:aaaaaaaaaaaaaaaaaaaaaaaa',
        nomeEvento: 'pedido:cancelado_automaticamente',
        carga: { pedido: pedidoPainelDe(cancelado, null) },
      },
    ]);
    expect(
      eventoPedidoCanceladoAutomaticamente.carga.parse(
        emissor.emitidos[0].carga,
      ),
    ).toEqual(emissor.emitidos[0].carga);
  });

  it('pedido atualizado: pedido:atualizado no /painel da loja e no /acompanhamento do pedido', () => {
    const confirmado = { ...PEDIDO, status: 'confirmado' as const };

    notificador.pedidoAtualizado(ANA, confirmado, null);

    expect(emissor.emitidos).toEqual([
      {
        namespace: '/painel',
        sala: 'loja:aaaaaaaaaaaaaaaaaaaaaaaa',
        nomeEvento: 'pedido:atualizado',
        carga: { pedido: pedidoPainelDe(confirmado, null) },
      },
      {
        namespace: '/acompanhamento',
        sala: 'pedido:cccccccccccccccccccccccc',
        nomeEvento: 'pedido:atualizado',
        carga: { pedido: pedidoPublicoDe(confirmado, null) },
      },
    ]);
    expect(
      eventoPedidoAtualizadoPainel.carga.parse(emissor.emitidos[0].carga),
    ).toEqual(cargaPedidoPainelSchema.parse(emissor.emitidos[0].carga));
    expect(
      eventoPedidoAtualizadoAcompanhamento.carga.parse(
        emissor.emitidos[1].carga,
      ),
    ).toEqual(cargaPedidoPublicoSchema.parse(emissor.emitidos[1].carga));
  });

  it('seção 11.16: com PIX, a carga do painel traz a situação e a do acompanhamento, o Copia e Cola', () => {
    const aguardando = {
      ...PEDIDO,
      status: 'aguardando_pagamento' as const,
      formaPagamento: 'pix' as const,
    };

    notificador.pedidoAtualizado(ANA, aguardando, PAGAMENTO_PIX_DE_TESTE);

    const [painel, acompanhamento] = emissor.emitidos.map(({ carga }) => carga);
    expect(cargaPedidoPainelSchema.parse(painel).pedido.pagamento.pix).toEqual({
      provedor: 'mercado_pago',
      situacao: 'pendente',
    });
    expect(cargaPedidoPublicoSchema.parse(acompanhamento).pedido.pix).toEqual({
      copiaECola: PAGAMENTO_PIX_DE_TESTE.copiaECola,
      expiraEm: PAGAMENTO_PIX_DE_TESTE.expiraEm.toISOString(),
    });
  });

  it('RNF02: o emissor que lança não sai do notificador; a falha vai para o log de erro', () => {
    emissor.falhar = true;

    expect(() => notificador.pedidoRecebido(ANA, PEDIDO, null)).not.toThrow();
    expect(() => notificador.pedidoAtualizado(ANA, PEDIDO, null)).not.toThrow();
    expect(registro.erros).toEqual([
      expect.stringContaining('pedido:recebido em /painel'),
      expect.stringContaining('pedido:atualizado em /painel'),
      expect.stringContaining('pedido:atualizado em /acompanhamento'),
    ]);
    expect(registro.erros.every((e) => e.includes('emissor fora do ar'))).toBe(
      true,
    );
  });

  it('a falha do aviso ao painel não impede o do acompanhamento', () => {
    emissor.falharEm = '/painel';

    notificador.pedidoAtualizado(ANA, PEDIDO, null);

    expect(emissor.emitidos.map((e) => e.namespace)).toEqual([
      '/acompanhamento',
    ]);
  });

  describe('pagamento confirmado (RF10, seção 5.4)', () => {
    const NOVO = {
      ...PEDIDO,
      status: 'novo' as const,
      formaPagamento: 'pix' as const,
    };
    const APROVADO = {
      ...PAGAMENTO_PIX_DE_TESTE,
      situacao: 'aprovado' as const,
    };

    it('pedido:recebido no /painel da loja, com o pagamento aprovado, e pedido:atualizado no /acompanhamento sem PIX a pagar', () => {
      notificador.pagamentoConfirmado(ANA, NOVO, APROVADO);

      expect(emissor.emitidos).toEqual([
        {
          namespace: '/painel',
          sala: 'loja:aaaaaaaaaaaaaaaaaaaaaaaa',
          nomeEvento: 'pedido:recebido',
          carga: { pedido: pedidoPainelDe(NOVO, APROVADO) },
        },
        {
          namespace: '/acompanhamento',
          sala: 'pedido:cccccccccccccccccccccccc',
          nomeEvento: 'pedido:atualizado',
          carga: { pedido: pedidoPublicoDe(NOVO, APROVADO) },
        },
      ]);
      expect(emissor.emitidos[0].carga).toMatchObject({
        pedido: {
          status: 'novo',
          pagamento: { pix: { situacao: 'aprovado' } },
        },
      });
      expect(emissor.emitidos[1].carga).toMatchObject({
        pedido: { status: 'novo', pix: null },
      });
      expect(
        cargaPedidoPainelSchema.parse(emissor.emitidos[0].carga),
      ).toBeDefined();
      expect(
        cargaPedidoPublicoSchema.parse(emissor.emitidos[1].carga),
      ).toBeDefined();
    });

    it('a falha do aviso ao painel não impede o do acompanhamento, e não lança', () => {
      emissor.falharEm = '/painel';

      notificador.pagamentoConfirmado(ANA, NOVO, APROVADO);

      expect(emissor.emitidos.map((e) => e.namespace)).toEqual([
        '/acompanhamento',
      ]);
      expect(registro.erros).toEqual([
        expect.stringContaining('pedido:recebido em /painel'),
      ]);
    });
  });
});
