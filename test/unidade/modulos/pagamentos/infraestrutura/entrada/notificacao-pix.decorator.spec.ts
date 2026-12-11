import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';

import { notificacaoPixDe } from '../../../../../../src/modulos/pagamentos/infraestrutura/entrada/notificacao-pix.decorator';

const requisicao = (rawBody: Buffer | undefined) =>
  ({
    headers: { 'x-payload-signature': 'abc' },
    query: { 'data.id': '555' },
    rawBody,
  }) as unknown as RawBodyRequest<Request>;

describe('notificacaoPixDe (seção 11.17, RNF08)', () => {
  it('leva cabeçalhos, query e os bytes exatos do corpo', () => {
    const corpo = Buffer.from('{ "id":"ORDE_1",  "x": 1 }');

    expect(notificacaoPixDe(requisicao(corpo))).toEqual({
      cabecalhos: { 'x-payload-signature': 'abc' },
      consulta: { 'data.id': '555' },
      corpoBruto: corpo,
    });
  });

  it('sem corpo: o corpo bruto é vazio', () => {
    expect(notificacaoPixDe(requisicao(undefined)).corpoBruto).toEqual(
      Buffer.alloc(0),
    );
  });
});
