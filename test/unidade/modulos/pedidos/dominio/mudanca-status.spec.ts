import { STATUS_PEDIDO, type StatusPedido } from '../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import {
  cancelamentoPeloCliente,
  comMudanca,
  MOTIVO_CANCELAMENTO_CLIENTE,
} from '../../../../../src/modulos/pedidos/dominio/mudanca-status';
import { pedidoDeTeste } from '../../../../apoio/pedido-de-teste';

const CRIADO_EM = new Date('2026-11-20T22:00:00.000Z');
const AGORA = new Date('2026-11-20T22:05:00.000Z');
const MENSAGEM_CLIENTE =
  'O pedido já foi confirmado pela loja. Para cancelar, fale com a loja.';

function erroDe(acao: () => unknown): ErroAplicacao {
  try {
    acao();
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroAplicacao);
    return erro as ErroAplicacao;
  }
  throw new Error('nenhum erro lançado');
}

describe('cancelamentoPeloCliente (RF19, seção 5.1)', () => {
  it.each<StatusPedido>(['novo', 'aguardando_pagamento'])(
    'em %s: a mudança para cancelado, a partir do status lido, com o motivo fixo',
    (status) => {
      expect(cancelamentoPeloCliente(pedidoDeTeste({ status }), AGORA)).toEqual(
        {
          de: status,
          registro: { status: 'cancelado', em: AGORA },
          campos: { motivoCancelamento: 'Cancelado pelo cliente.' },
        },
      );
    },
  );

  it.each(
    STATUS_PEDIDO.filter((s) => s !== 'novo' && s !== 'aguardando_pagamento'),
  )(
    'em %s: TRANSICAO_STATUS_INVALIDA com a mensagem para falar com a loja',
    (status) => {
      const erro = erroDe(() =>
        cancelamentoPeloCliente(pedidoDeTeste({ status }), AGORA),
      );

      expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
      expect(erro.message).toBe(MENSAGEM_CLIENTE);
      expect(erro.detalhes).toEqual([]);
    },
  );
});

describe('comMudanca', () => {
  it('troca o status, grava os campos e soma um registro ao histórico, sem mexer no resto', () => {
    const pedido = pedidoDeTeste({
      historicoStatus: [{ status: 'novo', em: CRIADO_EM }],
    });

    const mudado = comMudanca(pedido, cancelamentoPeloCliente(pedido, AGORA));

    expect(mudado).toEqual({
      ...pedido,
      status: 'cancelado',
      motivoCancelamento: MOTIVO_CANCELAMENTO_CLIENTE,
      historicoStatus: [
        { status: 'novo', em: CRIADO_EM },
        { status: 'cancelado', em: AGORA },
      ],
    });
    expect(pedido.status).toBe('novo');
    expect(pedido.historicoStatus).toHaveLength(1);
  });
});
