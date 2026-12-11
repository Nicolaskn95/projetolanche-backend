import { generateKeyPairSync, sign } from 'node:crypto';

import {
  assinaturaPagBankValida,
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

describe('assinaturaPagBankValida (ECDSA SHA-256, Base64)', () => {
  const corpoBruto = Buffer.from('{"id":"ORDE_1","charges":[]}');
  const par = () => {
    const { publicKey, privateKey } = generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
    });
    return {
      chavePublica: publicKey
        .export({ format: 'der', type: 'spki' })
        .toString('base64'),
      assinar: (corpo: Buffer) =>
        sign('sha256', corpo, privateKey).toString('base64'),
    };
  };
  const { chavePublica, assinar } = par();

  it('aceita a assinatura certa', () => {
    const assinatura = assinar(corpoBruto);
    expect(
      assinaturaPagBankValida({ chavePublica, assinatura, corpoBruto }),
    ).toBe(true);
  });

  it('recusa assinatura de outra chave', () => {
    const assinatura = par().assinar(corpoBruto);
    expect(
      assinaturaPagBankValida({ chavePublica, assinatura, corpoBruto }),
    ).toBe(false);
  });

  it('recusa corpo alterado em um byte', () => {
    const assinatura = assinar(corpoBruto);
    const alterado = Buffer.from(corpoBruto);
    alterado[5] ^= 1;
    expect(
      assinaturaPagBankValida({
        chavePublica,
        assinatura,
        corpoBruto: alterado,
      }),
    ).toBe(false);
  });

  it.each([undefined, '', ' , ', 'não é base64 de assinatura'])(
    'recusa assinatura ausente ou ilegível (%s)',
    (assinatura) => {
      expect(
        assinaturaPagBankValida({ chavePublica, assinatura, corpoBruto }),
      ).toBe(false);
    },
  );

  it('recusa chave ilegível sem lançar', () => {
    expect(
      assinaturaPagBankValida({
        chavePublica: 'xx',
        assinatura: assinar(corpoBruto),
        corpoBruto,
      }),
    ).toBe(false);
  });

  it('na troca de chave aceita se qualquer assinatura da lista confere', () => {
    const certa = assinar(corpoBruto);
    const outra = par().assinar(corpoBruto);
    for (const assinatura of [
      `${outra}, ${certa}`,
      `[${outra},${certa}]`,
      [outra, certa],
    ]) {
      expect(
        assinaturaPagBankValida({ chavePublica, assinatura, corpoBruto }),
      ).toBe(true);
    }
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
