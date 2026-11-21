import {
  STATUS_PEDIDO,
  TIPOS_ENTREGA,
  type StatusPedido,
  type TipoEntrega,
} from '../../../../../src/contratos';
import {
  acoesDoLojista,
  clientePodeCancelar,
  podeMudar,
  proximoStatus,
  type Ator,
} from '../../../../../src/modulos/pedidos/dominio/maquina-estados';

/**
 * Tabela "Quem pode o quê" (ARQUITETURA.md, seção 11.11), escrita à mão: cada linha é uma mudança
 * permitida; toda outra combinação (ator, tipo, atual, destino) é recusada.
 */
const PERMITIDAS = new Set([
  // Lojista avança (o tipo decide o passo depois de em_preparo).
  'lojista delivery novo→confirmado',
  'lojista retirada novo→confirmado',
  'lojista delivery confirmado→em_preparo',
  'lojista retirada confirmado→em_preparo',
  'lojista delivery em_preparo→saiu_para_entrega',
  'lojista retirada em_preparo→pronto_para_retirada',
  'lojista delivery saiu_para_entrega→concluido',
  'lojista retirada pronto_para_retirada→concluido',
  // Lojista recusa só no novo.
  'lojista delivery novo→recusado',
  'lojista retirada novo→recusado',
  // Lojista cancela de confirmado em diante (no novo só recusa, E2-4).
  'lojista delivery confirmado→cancelado',
  'lojista retirada confirmado→cancelado',
  'lojista delivery em_preparo→cancelado',
  'lojista retirada em_preparo→cancelado',
  'lojista delivery saiu_para_entrega→cancelado',
  'lojista retirada pronto_para_retirada→cancelado',
  // saiu_para_entrega só existe no Delivery e pronto_para_retirada só na Retirada; mas um pedido
  // que já está num deles (dado de outro tipo não chega lá) segue a tabela do status.
  'lojista retirada saiu_para_entrega→concluido',
  'lojista retirada saiu_para_entrega→cancelado',
  'lojista delivery pronto_para_retirada→concluido',
  'lojista delivery pronto_para_retirada→cancelado',
  // Cliente só cancela, em aguardando_pagamento e novo (RF19).
  'cliente delivery aguardando_pagamento→cancelado',
  'cliente retirada aguardando_pagamento→cancelado',
  'cliente delivery novo→cancelado',
  'cliente retirada novo→cancelado',
]);

const ATORES: readonly Ator[] = ['lojista', 'cliente'];

const combinacoes = ATORES.flatMap((ator) =>
  TIPOS_ENTREGA.flatMap((tipo) =>
    STATUS_PEDIDO.flatMap((atual) =>
      STATUS_PEDIDO.map((destino) => ({ ator, tipo, atual, destino })),
    ),
  ),
);

describe('máquina de estados do pedido (seção 5.1; ARQUITETURA.md, seção 11.11)', () => {
  it.each(combinacoes)(
    '$ator, $tipo: $atual → $destino segue a tabela',
    ({ ator, tipo, atual, destino }) => {
      const chave = `${ator} ${tipo} ${atual}→${destino}`;
      expect(podeMudar(ator, tipo, atual, destino)).toBe(PERMITIDAS.has(chave));
    },
  );

  it('pedir o status em que o pedido já está é recusado para os dois atores', () => {
    for (const { ator, tipo, atual } of combinacoes) {
      expect(podeMudar(ator, tipo, atual, atual)).toBe(false);
    }
  });

  it('saiu_para_entrega só no Delivery e pronto_para_retirada só na Retirada', () => {
    expect(
      podeMudar('lojista', 'retirada', 'em_preparo', 'saiu_para_entrega'),
    ).toBe(false);
    expect(
      podeMudar('lojista', 'delivery', 'em_preparo', 'pronto_para_retirada'),
    ).toBe(false);
  });

  it('no novo o lojista recusa e não cancela (E2-4)', () => {
    expect(podeMudar('lojista', 'delivery', 'novo', 'recusado')).toBe(true);
    expect(podeMudar('lojista', 'delivery', 'novo', 'cancelado')).toBe(false);
  });
});

describe('ações do lojista em cada status (pedidoPainelSchema.acoes)', () => {
  type Acoes = [StatusPedido | null, boolean, boolean];
  const ESPERADAS: Record<TipoEntrega, Record<StatusPedido, Acoes>> = {
    delivery: {
      aguardando_pagamento: [null, false, false],
      novo: ['confirmado', true, false],
      confirmado: ['em_preparo', false, true],
      em_preparo: ['saiu_para_entrega', false, true],
      saiu_para_entrega: ['concluido', false, true],
      pronto_para_retirada: ['concluido', false, true],
      concluido: [null, false, false],
      recusado: [null, false, false],
      cancelado: [null, false, false],
    },
    retirada: {
      aguardando_pagamento: [null, false, false],
      novo: ['confirmado', true, false],
      confirmado: ['em_preparo', false, true],
      em_preparo: ['pronto_para_retirada', false, true],
      saiu_para_entrega: ['concluido', false, true],
      pronto_para_retirada: ['concluido', false, true],
      concluido: [null, false, false],
      recusado: [null, false, false],
      cancelado: [null, false, false],
    },
  };

  const casos = TIPOS_ENTREGA.flatMap((tipo) =>
    STATUS_PEDIDO.map((status) => ({ tipo, status })),
  );

  it.each(casos)('$tipo, $status', ({ tipo, status }) => {
    const [proximo, podeRecusar, podeCancelar] = ESPERADAS[tipo][status];
    expect(acoesDoLojista(status, tipo)).toEqual({
      proximoStatus: proximo,
      podeRecusar,
      podeCancelar,
    });
    expect(proximoStatus(status, tipo)).toBe(proximo);
  });
});

describe('cancelamento pelo cliente (pedidoPublicoSchema.podeCancelar, RF19)', () => {
  it.each(STATUS_PEDIDO)('%s', (status) => {
    expect(clientePodeCancelar(status)).toBe(
      status === 'aguardando_pagamento' || status === 'novo',
    );
  });
});
