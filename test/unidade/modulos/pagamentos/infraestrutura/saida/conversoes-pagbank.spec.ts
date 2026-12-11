import {
  converterSituacaoPagBank,
  idPedidoDaNotificacao,
} from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/conversoes-pagbank';

describe('converterSituacaoPagBank (documentação do PagBank)', () => {
  it.each([
    ['PAID', 0, 'aprovado'],
    ['WAITING', 0, 'pendente'],
    ['CANCELED', 1000, 'estornado'],
    ['CANCELED', 1, 'estornado'],
    ['CANCELED', 0, 'outra'],
    ['DECLINED', 0, 'outra'],
    ['STATUS_NOVO', 0, 'outra'],
  ])('%s com %i devolvidos: %s', (status, estornado, esperado) => {
    expect(converterSituacaoPagBank(status, estornado)).toBe(esperado);
  });
});

describe('idPedidoDaNotificacao', () => {
  const corpo = (texto: string) => Buffer.from(texto);

  it('lê o id do pedido', () => {
    expect(
      idPedidoDaNotificacao(corpo('{"id":"ORDE_ABC","reference_id":"x"}')),
    ).toBe('ORDE_ABC');
  });

  it.each([
    '{"id":"CHAR_1"}',
    '{"id":7}',
    '{"charges":[{"id":"ORDE_1"}]}',
    'null',
    'isto não é JSON',
    '',
  ])('sem id de pedido em %s', (texto) => {
    expect(idPedidoDaNotificacao(corpo(texto))).toBeUndefined();
  });
});
