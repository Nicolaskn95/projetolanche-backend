import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import {
  assinaturaEmTeste,
  bloqueioDe,
  vencimentoGravado,
  type Assinatura,
} from '../../../../../src/modulos/assinaturas/dominio/assinatura';
import {
  inicioDaCobranca,
  novoVencimento,
  passoAoAssinar,
} from '../../../../../src/modulos/assinaturas/dominio/cobranca-mensal';

const FIM_TESTE = new Date('2026-12-06T12:00:00.000Z');
const LOJA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');

function assinatura(mudancas: Partial<Assinatura>): Assinatura {
  return {
    ...assinaturaEmTeste(LOJA, new Date('2026-11-29T12:00:00.000Z')),
    ...mudancas,
  };
}

describe('inicioDaCobranca (E6-4 (a))', () => {
  it('assinando antes do fim do teste, a primeira cobrança é no fim do teste', () => {
    expect(
      inicioDaCobranca(FIM_TESTE, new Date(FIM_TESTE.getTime() - 1)),
    ).toEqual(FIM_TESTE);
  });

  it('assinando no fim do teste ou depois, a cobrança é na hora (null)', () => {
    expect(inicioDaCobranca(FIM_TESTE, FIM_TESTE)).toBeNull();
    expect(
      inicioDaCobranca(FIM_TESTE, new Date(FIM_TESTE.getTime() + 1)),
    ).toBeNull();
  });
});

describe('passoAoAssinar (E6-6 (a))', () => {
  it('com assinatura autorizada: recusa', () => {
    expect(
      passoAoAssinar(
        assinatura({ situacao: 'autorizada', idMercadoPago: 'mp-1' }),
      ),
    ).toEqual({ tipo: 'recusar' });
  });

  it.each(['aguardando_autorizacao', 'pausada'] as const)(
    'com assinatura %s: cancela a anterior antes de criar',
    (situacao) => {
      expect(
        passoAoAssinar(assinatura({ situacao, idMercadoPago: 'mp-1' })),
      ).toEqual({ tipo: 'criar', cancelarAntes: 'mp-1' });
    },
  );

  it.each(['sem_assinatura', 'cancelada'] as const)(
    'com %s: cria sem cancelar',
    (situacao) => {
      expect(
        passoAoAssinar(assinatura({ situacao, idMercadoPago: 'mp-1' })),
      ).toEqual({ tipo: 'criar', cancelarAntes: null });
    },
  );

  it('pendente sem identificador no Mercado Pago: não há o que cancelar', () => {
    expect(
      passoAoAssinar(
        assinatura({ situacao: 'aguardando_autorizacao', idMercadoPago: null }),
      ),
    ).toEqual({ tipo: 'criar', cancelarAntes: null });
  });
});

describe('novoVencimento (seção 11.36, E6-7 (a))', () => {
  const COBRADA = new Date('2027-01-31T15:00:00.000Z');

  it('próxima cobrança relida posterior à cobrança: é o novo vencimento', () => {
    const proxima = new Date('2027-03-03T15:00:00.000Z');

    expect(novoVencimento(COBRADA, proxima)).toEqual({
      vencimentoEm: proxima,
      pelaProximaCobranca: true,
    });
  });

  it('sem próxima cobrança: a data da cobrança + 1 mês, no fuso de São Paulo', () => {
    expect(novoVencimento(COBRADA, null)).toEqual({
      vencimentoEm: new Date('2027-02-28T15:00:00.000Z'),
      pelaProximaCobranca: false,
    });
  });

  it('próxima cobrança igual ou anterior à cobrança: a data da cobrança + 1 mês', () => {
    const esperado = new Date('2027-02-28T15:00:00.000Z');

    expect(novoVencimento(COBRADA, COBRADA).vencimentoEm).toEqual(esperado);
    expect(
      novoVencimento(COBRADA, new Date(COBRADA.getTime() - 1)).vencimentoEm,
    ).toEqual(esperado);
  });

  it('virada do ano e 29/02', () => {
    expect(
      novoVencimento(new Date('2026-12-10T12:00:00.000Z'), null).vencimentoEm,
    ).toEqual(new Date('2027-01-10T12:00:00.000Z'));
    expect(
      novoVencimento(new Date('2028-01-31T12:00:00.000Z'), null).vencimentoEm,
    ).toEqual(new Date('2028-02-29T12:00:00.000Z'));
  });
});

describe('bloqueioDe (RF33)', () => {
  it('é o vencimento + 3 dias', () => {
    expect(bloqueioDe(FIM_TESTE)).toEqual(new Date('2026-12-09T12:00:00.000Z'));
  });
});

describe('vencimentoGravado (seção 4.14)', () => {
  it('documento sem vencimento: o fim do teste; com vencimento: ele', () => {
    const vencimento = new Date('2027-01-06T12:00:00.000Z');

    expect(vencimentoGravado(undefined, FIM_TESTE)).toEqual(FIM_TESTE);
    expect(vencimentoGravado(vencimento, FIM_TESTE)).toEqual(vencimento);
  });
});
