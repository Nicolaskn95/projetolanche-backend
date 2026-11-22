import { createHmac } from 'node:crypto';

import {
  assinaturaMercadoPagoValida,
  centavosParaReais,
  converterStatusPagamento,
  reaisParaCentavos,
} from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/conversoes-mercado-pago';

describe('centavosParaReais e reaisParaCentavos', () => {
  it.each([
    [1, 0.01],
    [1999, 19.99],
    [3500, 35],
    [0, 0],
    [10, 0.1],
  ])('%i centavos <-> %d reais', (centavos, reais) => {
    expect(centavosParaReais(centavos)).toBe(reais);
    expect(reaisParaCentavos(reais)).toBe(centavos);
  });

  it('arredonda para o centavo mais próximo ao voltar', () => {
    expect(reaisParaCentavos(19.989999999999998)).toBe(1999);
    expect(reaisParaCentavos(0.004)).toBe(0);
    expect(reaisParaCentavos(0.005)).toBe(1);
    expect(reaisParaCentavos(1.234)).toBe(123);
  });
});

describe('converterStatusPagamento (seção 11.14)', () => {
  it.each([
    ['approved', 'aprovado'],
    ['pending', 'pendente'],
    ['in_process', 'pendente'],
    ['refunded', 'estornado'],
    ['rejected', 'outra'],
    ['cancelled', 'outra'],
    ['authorized', 'outra'],
    ['charged_back', 'outra'],
    ['', 'outra'],
  ])('%j vira %s', (status, situacao) => {
    expect(converterStatusPagamento(status)).toBe(situacao);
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
