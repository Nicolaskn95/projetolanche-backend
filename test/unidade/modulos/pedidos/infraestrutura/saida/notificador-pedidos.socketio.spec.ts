import { Logger } from '@nestjs/common';

import {
  cargaPedidoPainelSchema,
  cargaPedidoPublicoSchema,
  eventoPedidoAtualizadoAcompanhamento,
  eventoPedidoAtualizadoPainel,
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
    notificador.pedidoRecebido(ANA, PEDIDO);

    expect(emissor.emitidos).toEqual([
      {
        namespace: '/painel',
        sala: 'loja:aaaaaaaaaaaaaaaaaaaaaaaa',
        nomeEvento: 'pedido:recebido',
        carga: { pedido: pedidoPainelDe(PEDIDO) },
      },
    ]);
    expect(eventoPedidoRecebido.carga.parse(emissor.emitidos[0].carga)).toEqual(
      emissor.emitidos[0].carga,
    );
  });

  it('pedido atualizado: pedido:atualizado no /painel da loja e no /acompanhamento do pedido', () => {
    const confirmado = { ...PEDIDO, status: 'confirmado' as const };

    notificador.pedidoAtualizado(ANA, confirmado);

    expect(emissor.emitidos).toEqual([
      {
        namespace: '/painel',
        sala: 'loja:aaaaaaaaaaaaaaaaaaaaaaaa',
        nomeEvento: 'pedido:atualizado',
        carga: { pedido: pedidoPainelDe(confirmado) },
      },
      {
        namespace: '/acompanhamento',
        sala: 'pedido:cccccccccccccccccccccccc',
        nomeEvento: 'pedido:atualizado',
        carga: { pedido: pedidoPublicoDe(confirmado) },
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

  it('RNF02: o emissor que lança não sai do notificador; a falha vai para o log de erro', () => {
    emissor.falhar = true;

    expect(() => notificador.pedidoRecebido(ANA, PEDIDO)).not.toThrow();
    expect(() => notificador.pedidoAtualizado(ANA, PEDIDO)).not.toThrow();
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

    notificador.pedidoAtualizado(ANA, PEDIDO);

    expect(emissor.emitidos.map((e) => e.namespace)).toEqual([
      '/acompanhamento',
    ]);
  });
});
