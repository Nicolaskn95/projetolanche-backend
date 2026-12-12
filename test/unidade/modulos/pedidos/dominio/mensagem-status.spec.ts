import { STATUS_PEDIDO } from '../../../../../src/contratos';
import {
  decisaoDoEnvio,
  linkDoPedido,
  statusTemMensagem,
  textoDaMensagemStatus,
  type DadosDaMensagem,
} from '../../../../../src/modulos/pedidos/dominio/mensagem-status';

const DADOS: DadosDaMensagem = {
  loja: 'Lanche Ana',
  numero: 12,
  link: 'https://app.exemplo.com/lanche-ana/pedidos/TOKEN',
  previsaoEm: null,
  motivoCancelamento: null,
};
const LINK = '\nAcompanhe: https://app.exemplo.com/lanche-ana/pedidos/TOKEN';

describe('statusTemMensagem (seção 5.1; seção 11.24)', () => {
  it.each([
    'novo',
    'confirmado',
    'em_preparo',
    'saiu_para_entrega',
    'pronto_para_retirada',
    'recusado',
    'cancelado',
  ] as const)('%s tem mensagem', (status) => {
    expect(statusTemMensagem(status)).toBe(true);
  });

  it.each(['aguardando_pagamento', 'concluido'] as const)(
    '%s não tem mensagem',
    (status) => {
      expect(statusTemMensagem(status)).toBe(false);
    },
  );

  it('cobre todos os status', () => {
    expect(STATUS_PEDIDO).toHaveLength(9);
  });
});

describe('textoDaMensagemStatus (seção 11.24)', () => {
  it.each([
    ['novo', 'Lanche Ana: recebemos seu pedido #12.'],
    ['em_preparo', 'Lanche Ana: seu pedido #12 está em preparo.'],
    ['saiu_para_entrega', 'Lanche Ana: seu pedido #12 saiu para entrega.'],
    [
      'pronto_para_retirada',
      'Lanche Ana: seu pedido #12 está pronto para retirada.',
    ],
  ] as const)('%s', (status, frase) => {
    expect(textoDaMensagemStatus(status, DADOS)).toBe(frase + LINK);
  });

  it('confirmado sem previsão', () => {
    expect(textoDaMensagemStatus('confirmado', DADOS)).toBe(
      'Lanche Ana: pedido #12 confirmado.' + LINK,
    );
  });

  it('confirmado com previsão na hora de São Paulo', () => {
    const previsaoEm = new Date('2026-11-20T23:45:00.000Z');
    expect(textoDaMensagemStatus('confirmado', { ...DADOS, previsaoEm })).toBe(
      'Lanche Ana: pedido #12 confirmado. Previsão: 20:45.' + LINK,
    );
  });

  it.each([
    ['recusado', 'recusado'],
    ['cancelado', 'cancelado'],
  ] as const)('%s traz o motivo', (status, palavra) => {
    expect(
      textoDaMensagemStatus(status, {
        ...DADOS,
        motivoCancelamento: 'Sem estoque.',
      }),
    ).toBe(`Lanche Ana: pedido #12 ${palavra}.\nMotivo: Sem estoque.` + LINK);
  });

  it.each(['aguardando_pagamento', 'concluido'] as const)(
    '%s não tem texto',
    (status) => {
      expect(() => textoDaMensagemStatus(status, DADOS)).toThrow(
        `O status ${status} não tem mensagem.`,
      );
    },
  );
});

describe('linkDoPedido (RF07)', () => {
  it('une URL do front-end, slug e token', () => {
    expect(linkDoPedido('https://app.exemplo.com', 'ana', 'T')).toBe(
      'https://app.exemplo.com/ana/pedidos/T',
    );
  });
});

describe('decisaoDoEnvio (seção 11.24, passo 3)', () => {
  it.each([
    ['enviada', 'concluir'],
    ['sem_conexao', 'informar'],
    ['numero_invalido', 'avisar'],
    ['indisponivel', 'repetir'],
    ['sem_confirmacao', 'nao_repetir'],
  ] as const)('%s: %s', (resultado, decisao) => {
    expect(decisaoDoEnvio(resultado)).toBe(decisao);
  });
});
