import { createHmac } from 'node:crypto';

import {
  assinaturaMercadoPagoValida,
  centavosParaReais,
  codigosDoErro,
  converterStatusOrder,
  duracaoEmMinutos,
  reaisParaCentavos,
  resumoDoErro,
} from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/conversoes-mercado-pago';

describe('centavosParaReais e reaisParaCentavos', () => {
  it.each([
    [1, '0.01'],
    [1999, '19.99'],
    [3500, '35.00'],
    [0, '0.00'],
    [10, '0.10'],
    [150, '1.50'],
  ])('%i centavos <-> "%s" reais', (centavos, reais) => {
    expect(centavosParaReais(centavos)).toBe(reais);
    expect(reaisParaCentavos(reais)).toBe(centavos);
  });

  it('arredonda para o centavo mais próximo ao voltar', () => {
    expect(reaisParaCentavos('19.989999999999998')).toBe(1999);
    expect(reaisParaCentavos('0.004')).toBe(0);
    expect(reaisParaCentavos('0.005')).toBe(1);
    expect(reaisParaCentavos('1.234')).toBe(123);
  });
});

describe('duracaoEmMinutos', () => {
  it.each([
    [0, 31 * 60_000, 'PT31M'],
    [0, 31 * 60_000 + 1, 'PT32M'],
    [1000, 1000 + 60_000, 'PT1M'],
  ])('de %i a %i ms: %s', (de, ate, esperado) => {
    expect(duracaoEmMinutos(de, ate)).toBe(esperado);
  });
});

describe('converterStatusOrder (documentação de orders)', () => {
  it.each([
    ['action_required', 'waiting_transfer', 'pendente'],
    ['processed', 'accredited', 'aprovado'],
    ['refunded', 'refunded', 'estornado'],
    ['refunded', undefined, 'estornado'],
    ['processed', 'partially_refunded', 'outra'],
    ['processed', undefined, 'outra'],
    ['canceled', 'canceled', 'outra'],
    ['expired', 'expired', 'outra'],
    ['', undefined, 'outra'],
  ])('%j / %j vira %s', (status, detalhe, situacao) => {
    expect(converterStatusOrder(status, detalhe)).toBe(situacao);
  });
});

describe('resumoDoErro e codigosDoErro (log sem o corpo inteiro)', () => {
  it('formato cause (payments)', () => {
    const corpo = {
      message: 'Invalid user identification',
      cause: [{ code: 4390, description: 'payer inválido', data: 'x' }],
    };

    expect(resumoDoErro(corpo)).toBe(
      'Invalid user identification | 4390 payer inválido',
    );
    expect(codigosDoErro(corpo)).toEqual(['4390']);
  });

  it('formato errors (orders)', () => {
    const corpo = {
      errors: [{ code: 'order_not_found', message: 'sem order' }],
    };

    expect(resumoDoErro(corpo)).toBe('order_not_found sem order');
    expect(codigosDoErro(corpo)).toEqual(['order_not_found']);
  });

  it('descrição vazia não cai para a mensagem do item', () => {
    expect(
      resumoDoErro({
        errors: [
          { code: 1, description: '', message: 'm' },
          { code: 0, description: 'zero' },
        ],
      }),
    ).toBe('1 | 0 zero');
  });

  it('item sem código e sem texto, e corpo desconhecido', () => {
    expect(resumoDoErro({ errors: [{}] })).toBe('');
    expect(codigosDoErro({ errors: [{}] })).toEqual([]);
    expect(resumoDoErro('texto')).toBe('');
    expect(codigosDoErro(undefined)).toEqual([]);
  });
});

describe('assinaturaMercadoPagoValida (RNF08)', () => {
  const segredo = 'segredo-webhook';
  const manifesto = (id: string, req: string, ts: string) =>
    `id:${id};request-id:${req};ts:${ts};`;
  const hmac = (texto: string, chave = segredo) =>
    createHmac('sha256', chave).update(texto).digest('hex');
  const certa = {
    segredo,
    assinatura: `ts=1700000000,v1=${hmac(manifesto('123', 'req-1', '1700000000'))}`,
    idRequisicao: 'req-1',
    idDados: '123',
  };

  it('aceita a assinatura certa', () => {
    expect(assinaturaMercadoPagoValida(certa)).toBe(true);
  });

  it('aceita as partes do cabeçalho em outra ordem e com espaço', () => {
    const v1 = hmac(manifesto('123', 'req-1', '1700000000'));

    expect(
      assinaturaMercadoPagoValida({
        ...certa,
        assinatura: `v1=${v1}, ts=1700000000`,
      }),
    ).toBe(true);
  });

  it('usa o data.id em minúsculas no manifesto', () => {
    const v1 = hmac(manifesto('abc', 'req-1', '1700000000'));

    expect(
      assinaturaMercadoPagoValida({
        ...certa,
        idDados: 'ABC',
        assinatura: `ts=1700000000,v1=${v1}`,
      }),
    ).toBe(true);
  });

  it.each([
    ['assinatura de outro segredo', { segredo: 'outro-segredo' }],
    ['data.id diferente', { idDados: '124' }],
    ['x-request-id diferente', { idRequisicao: 'req-2' }],
    [
      'ts alterado',
      { assinatura: certa.assinatura.replace('1700000000', '1700000001') },
    ],
    ['v1 errado', { assinatura: 'ts=1700000000,v1=' + 'a'.repeat(64) }],
    ['v1 curto', { assinatura: 'ts=1700000000,v1=abcd' }],
    ['v1 que não é hexadecimal', { assinatura: 'ts=1700000000,v1=zzzz' }],
    ['v1 vazio', { assinatura: 'ts=1700000000,v1=' }],
    ['x-signature ausente', { assinatura: undefined }],
    ['x-signature vazio', { assinatura: '' }],
    [
      'x-signature sem ts',
      { assinatura: certa.assinatura.replace('ts=1700000000,', '') },
    ],
    ['x-signature sem v1', { assinatura: 'ts=1700000000' }],
    ['x-signature malformado', { assinatura: 'lixo' }],
    ['x-request-id ausente', { idRequisicao: undefined }],
    ['x-request-id vazio', { idRequisicao: '' }],
    ['data.id ausente', { idDados: undefined }],
    ['data.id vazio', { idDados: '' }],
  ])('recusa: %s', (_caso, mudanca) => {
    expect(assinaturaMercadoPagoValida({ ...certa, ...mudanca })).toBe(false);
  });

  it('recusa o v1 certo seguido de lixo (tamanho diferente)', () => {
    expect(
      assinaturaMercadoPagoValida({
        ...certa,
        assinatura: certa.assinatura + '00',
      }),
    ).toBe(false);
  });
});
