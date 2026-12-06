import {
  STATUS_PEDIDO,
  TRANSICOES_STATUS_PEDIDO,
  type StatusPedido,
} from '../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import {
  avancoPeloLojista,
  cancelamentoPeloCliente,
  cancelamentoPorFaltaDeResposta,
  comMudanca,
  confirmacaoDoPagamento,
  encerramentoPeloLojista,
  expiracaoDoPagamento,
  MOTIVO_CANCELAMENTO_CLIENTE,
  MOTIVO_PIX_EXPIRADO,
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
          campos: {
            motivoCancelamento: 'Cancelado pelo cliente.',
            origemCancelamento: 'cliente',
            canceladoEm: AGORA,
          },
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
      origemCancelamento: 'cliente',
      canceladoEm: AGORA,
      historicoStatus: [
        { status: 'novo', em: CRIADO_EM },
        { status: 'cancelado', em: AGORA },
      ],
    });
    expect(pedido.status).toBe('novo');
    expect(pedido.historicoStatus).toHaveLength(1);
  });
});

const TEMPOS = {
  tempoEstimadoEntregaMinutos: 50,
  tempoEstimadoRetiradaMinutos: 20,
} as const;

describe('avancoPeloLojista (RF09, seção 5.1)', () => {
  it('E2-2: confirmar grava a previsão = instante + tempo do tipo do pedido', () => {
    const pedido = pedidoDeTeste({ status: 'novo', tipo: 'delivery' });

    expect(avancoPeloLojista(pedido, 'confirmado', AGORA, TEMPOS)).toEqual({
      de: 'novo',
      registro: { status: 'confirmado', em: AGORA },
      campos: { previsaoEm: new Date('2026-11-20T22:55:00.000Z') },
    });
  });

  it('E2-2: loja sem tempo para o tipo grava previsão null', () => {
    const pedido = pedidoDeTeste({ status: 'novo', tipo: 'retirada' });

    const mudanca = avancoPeloLojista(pedido, 'confirmado', AGORA, {
      ...TEMPOS,
      tempoEstimadoRetiradaMinutos: null,
    });

    expect(mudanca.campos).toEqual({ previsaoEm: null });
  });

  it('concluir grava concluidoEm = instante da conclusão (coluna Concluído, E2-3)', () => {
    const pedido = pedidoDeTeste({ status: 'pronto_para_retirada' });

    expect(avancoPeloLojista(pedido, 'concluido', AGORA, TEMPOS)).toEqual({
      de: 'pronto_para_retirada',
      registro: { status: 'concluido', em: AGORA },
      campos: { concluidoEm: AGORA },
    });
  });

  it('os outros avanços só mudam o status', () => {
    const pedido = pedidoDeTeste({ status: 'em_preparo', tipo: 'delivery' });

    expect(
      avancoPeloLojista(pedido, 'saiu_para_entrega', AGORA, TEMPOS).campos,
    ).toEqual({});
  });

  it.each<[StatusPedido, 'delivery' | 'retirada', StatusPedido, string]>([
    ['em_preparo', 'retirada', 'saiu_para_entrega', 'Em Preparo'],
    ['em_preparo', 'delivery', 'pronto_para_retirada', 'Em Preparo'],
    ['confirmado', 'delivery', 'confirmado', 'Confirmado'],
    ['novo', 'delivery', 'em_preparo', 'Novo'],
    ['concluido', 'retirada', 'concluido', 'Concluído'],
  ])(
    'de %s (%s) para %s: TRANSICAO_STATUS_INVALIDA com o status atual (%s)',
    (status, tipo, destino, rotulo) => {
      const erro = erroDe(() =>
        avancoPeloLojista(
          pedidoDeTeste({ status, tipo }),
          destino as 'confirmado',
          AGORA,
          TEMPOS,
        ),
      );

      expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
      expect(erro.message).toBe(
        `Esta mudança não é permitida: o pedido está em ${rotulo}.`,
      );
    },
  );
});

describe('encerramentoPeloLojista (RF26, E2-4)', () => {
  it('recusar um novo grava o motivo digitado', () => {
    expect(
      encerramentoPeloLojista(
        pedidoDeTeste({ status: 'novo' }),
        'recusado',
        'Acabou o pão.',
        AGORA,
      ),
    ).toEqual({
      de: 'novo',
      registro: { status: 'recusado', em: AGORA },
      campos: { motivoCancelamento: 'Acabou o pão.' },
    });
  });

  it('cancelar um em preparo grava o motivo digitado', () => {
    expect(
      encerramentoPeloLojista(
        pedidoDeTeste({ status: 'em_preparo' }),
        'cancelado',
        'Sem entregador.',
        AGORA,
      ),
    ).toMatchObject({
      de: 'em_preparo',
      registro: { status: 'cancelado', em: AGORA },
      campos: {
        motivoCancelamento: 'Sem entregador.',
        origemCancelamento: 'lojista',
        canceladoEm: AGORA,
      },
    });
  });

  it.each<[StatusPedido, 'recusado' | 'cancelado', string]>([
    ['novo', 'cancelado', 'Novo'],
    ['confirmado', 'recusado', 'Confirmado'],
    ['cancelado', 'cancelado', 'Cancelado'],
  ])(
    'em %s, %s: TRANSICAO_STATUS_INVALIDA com o status atual',
    (status, destino, rotulo) => {
      const erro = erroDe(() =>
        encerramentoPeloLojista(
          pedidoDeTeste({ status }),
          destino,
          'Motivo.',
          AGORA,
        ),
      );

      expect(erro.codigo).toBe('TRANSICAO_STATUS_INVALIDA');
      expect(erro.message).toBe(
        `Esta mudança não é permitida: o pedido está em ${rotulo}.`,
      );
    },
  );
});

describe('confirmacaoDoPagamento (seção 5.4, RF10)', () => {
  it('tira o pedido de aguardando_pagamento para novo, com data e hora no histórico', () => {
    const mudanca = confirmacaoDoPagamento(AGORA, 15);
    expect(mudanca).toEqual({
      de: 'aguardando_pagamento',
      registro: { status: 'novo', em: AGORA },
      campos: {
        prazoAceiteMinutos: 15,
        limiteAceiteEm: new Date('2026-11-20T22:20:00.000Z'),
      },
    });
    expect(
      comMudanca(pedidoDeTeste({ status: 'aguardando_pagamento' }), mudanca)
        .historicoStatus,
    ).toEqual([{ status: 'novo', em: AGORA }]);
  });

  it('a transição existe nos contratos: aguardando_pagamento para novo', () => {
    expect(TRANSICOES_STATUS_PEDIDO.aguardando_pagamento).toContain('novo');
  });
});

describe('expiracaoDoPagamento (seção 5.4, seção 11.18)', () => {
  it('tira o pedido de aguardando_pagamento para cancelado, com o motivo do PIX expirado e data e hora', () => {
    const mudanca = expiracaoDoPagamento(AGORA);
    expect(mudanca).toEqual({
      de: 'aguardando_pagamento',
      registro: { status: 'cancelado', em: AGORA },
      campos: {
        motivoCancelamento: 'O pagamento PIX não foi confirmado em 30 minutos.',
        origemCancelamento: 'pix_expirado',
        canceladoEm: AGORA,
      },
    });
    expect(MOTIVO_PIX_EXPIRADO).toBe(
      'O pagamento PIX não foi confirmado em 30 minutos.',
    );
  });

  it('a transição existe nos contratos: aguardando_pagamento para cancelado', () => {
    expect(TRANSICOES_STATUS_PEDIDO.aguardando_pagamento).toContain(
      'cancelado',
    );
  });
});

describe('cancelamentoPorFaltaDeResposta (RF37, seção 5.7)', () => {
  const LIMITE = new Date('2026-11-20T22:15:00.000Z');
  const noNovo = (campos = {}) =>
    pedidoDeTeste({ status: 'novo', limiteAceiteEm: LIMITE, ...campos });

  it.each([
    ['no limite', LIMITE],
    ['depois do limite', new Date('2026-11-20T22:15:00.001Z')],
  ])(
    '%s: novo vira cancelado com o motivo do RF37, a origem falta_resposta e a condição do limite',
    (_caso, em) => {
      expect(cancelamentoPorFaltaDeResposta(noNovo(), em)).toEqual({
        de: 'novo',
        registro: { status: 'cancelado', em },
        campos: {
          motivoCancelamento: 'A loja não confirmou seu pedido a tempo.',
          origemCancelamento: 'falta_resposta',
          canceladoEm: em,
        },
        limiteAceiteAte: em,
      });
    },
  );

  it('antes do limite: nenhuma mudança', () => {
    expect(
      cancelamentoPorFaltaDeResposta(
        noNovo(),
        new Date('2026-11-20T22:14:59.999Z'),
      ),
    ).toBeNull();
  });

  it('pedido em novo sem prazo gravado (antes da rc.3): nenhuma mudança (seção 12.13)', () => {
    expect(
      cancelamentoPorFaltaDeResposta(noNovo({ limiteAceiteEm: null }), AGORA),
    ).toBeNull();
  });

  it.each(STATUS_PEDIDO.filter((s) => s !== 'novo'))(
    'em %s (outra ação chegou antes): nenhuma mudança',
    (status) => {
      expect(
        cancelamentoPorFaltaDeResposta(
          noNovo({ status }),
          new Date('2026-11-20T23:00:00.000Z'),
        ),
      ).toBeNull();
    },
  );
});
