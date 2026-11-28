import {
  avaliarCupom,
  calcularDesconto,
  mensagemDescontoMudou,
  type Cupom,
} from '../../../../../src/modulos/cupons/dominio/cupom';

const AGORA = new Date('2026-11-28T15:00:00.000Z');

const CUPOM: Cupom = {
  id: 'c1',
  codigo: 'BEMVINDO',
  desconto: { tipo: 'valor_fixo', valor: 500 },
  validoAte: '2026-12-31',
  subtotalMinimo: 3000,
  limiteUsos: 10,
  umUsoPorCliente: false,
  usosRealizados: 0,
  ativo: true,
};

/** Sem uso reservado do cliente: as linhas 1 a 5 da seção 11.28. */
const semUsoDoCliente = (
  cupom: Cupom | null,
  subtotal: number,
  instante: Date,
) => avaliarCupom(cupom, false, subtotal, instante);

const com = (campos: Partial<Cupom>): Cupom => ({ ...CUPOM, ...campos });

describe('avaliarCupom (seção 5.5, RNF14)', () => {
  it('cupom válido devolve o desconto', () => {
    expect(semUsoDoCliente(CUPOM, 4000, AGORA)).toEqual({
      tipo: 'valido',
      cupomId: 'c1',
      codigo: 'BEMVINDO',
      desconto: 500,
      umUsoPorCliente: false,
    });
  });

  it.each<[string, Cupom | null, number, string]>([
    ['inexistente', null, 4000, 'Cupom não encontrado.'],
    ['inativo', com({ ativo: false }), 4000, 'Este cupom não está disponível.'],
    [
      'vencido ontem',
      com({ validoAte: '2026-11-27' }),
      4000,
      'Este cupom venceu em 27/11/2026.',
    ],
    [
      'esgotado com usos iguais ao limite',
      com({ limiteUsos: 3, usosRealizados: 3 }),
      4000,
      'Este cupom esgotou.',
    ],
    [
      'esgotado com usos acima do limite',
      com({ limiteUsos: 3, usosRealizados: 4 }),
      4000,
      'Este cupom esgotou.',
    ],
    [
      'abaixo do mínimo por R$ 0,01',
      CUPOM,
      2999,
      'Este cupom vale para pedidos a partir de R$ 30,00. Faltam R$ 0,01.',
    ],
    [
      'abaixo do mínimo',
      CUPOM,
      2250,
      'Este cupom vale para pedidos a partir de R$ 30,00. Faltam R$ 7,50.',
    ],
  ])('recusa: %s', (_nome, cupom, subtotal, mensagem) => {
    expect(semUsoDoCliente(cupom, subtotal, AGORA)).toEqual({
      tipo: 'invalido',
      mensagem,
    });
  });

  it('para no primeiro motivo, na ordem da seção 11.28', () => {
    const tudoErrado = com({
      ativo: false,
      validoAte: '2020-01-01',
      limiteUsos: 1,
      usosRealizados: 1,
    });
    expect(semUsoDoCliente(tudoErrado, 1, AGORA)).toMatchObject({
      mensagem: 'Este cupom não está disponível.',
    });
    expect(
      semUsoDoCliente(
        com({ validoAte: '2020-01-01', limiteUsos: 1, usosRealizados: 1 }),
        1,
        AGORA,
      ),
    ).toMatchObject({ mensagem: 'Este cupom venceu em 01/01/2020.' });
    expect(
      semUsoDoCliente(com({ limiteUsos: 1, usosRealizados: 1 }), 1, AGORA),
    ).toMatchObject({ mensagem: 'Este cupom esgotou.' });
  });

  it('o dia de validade vale até 23:59:59.999 de São Paulo', () => {
    const hoje = com({ validoAte: '2026-11-28' });
    // UTC já virou o dia (29), São Paulo ainda é 28 às 23:30.
    expect(
      semUsoDoCliente(hoje, 4000, new Date('2026-11-29T02:30:00.000Z')).tipo,
    ).toBe('valido');
    expect(
      semUsoDoCliente(hoje, 4000, new Date('2026-11-29T02:59:59.999Z')).tipo,
    ).toBe('valido');
    expect(
      semUsoDoCliente(hoje, 4000, new Date('2026-11-29T03:00:00.000Z')),
    ).toEqual({
      tipo: 'invalido',
      mensagem: 'Este cupom venceu em 28/11/2026.',
    });
  });

  it('sem validade, sem limite e sem mínimo, vale sempre', () => {
    const livre = com({
      validoAte: null,
      limiteUsos: null,
      usosRealizados: 9999,
      subtotalMinimo: 0,
    });
    expect(semUsoDoCliente(livre, 1, AGORA).tipo).toBe('valido');
  });

  it('um uso abaixo do limite e subtotal igual ao mínimo valem', () => {
    const quase = com({ limiteUsos: 3, usosRealizados: 2 });
    expect(semUsoDoCliente(quase, 3000, AGORA).tipo).toBe('valido');
  });
});

describe('avaliarCupom, linha 6: um uso por cliente (seção 5.5)', () => {
  const umPorCliente = com({ umUsoPorCliente: true });

  it('cliente com uso reservado num cupom de um uso por cliente: "Você já usou este cupom."', () => {
    expect(avaliarCupom(umPorCliente, true, 4000, AGORA)).toEqual({
      tipo: 'invalido',
      mensagem: 'Você já usou este cupom.',
    });
  });

  it('cliente sem uso reservado: vale, e a avaliação leva a opção para a reserva', () => {
    expect(avaliarCupom(umPorCliente, false, 4000, AGORA)).toMatchObject({
      tipo: 'valido',
      umUsoPorCliente: true,
    });
  });

  it('cupom sem a opção: o uso anterior do cliente não pesa', () => {
    expect(avaliarCupom(CUPOM, true, 4000, AGORA).tipo).toBe('valido');
  });

  it('é a última linha: o mínimo e o esgotado vêm antes', () => {
    expect(avaliarCupom(umPorCliente, true, 2999, AGORA)).toMatchObject({
      mensagem:
        'Este cupom vale para pedidos a partir de R$ 30,00. Faltam R$ 0,01.',
    });
    expect(
      avaliarCupom(
        com({ umUsoPorCliente: true, limiteUsos: 1, usosRealizados: 1 }),
        true,
        4000,
        AGORA,
      ),
    ).toMatchObject({ mensagem: 'Este cupom esgotou.' });
  });
});

describe('mensagemDescontoMudou (seção 5.6)', () => {
  it('mostra o desconto visto e o novo, em reais', () => {
    expect(
      mensagemDescontoMudou('BEMVINDO', { esperado: 500, calculado: 400 }),
    ).toBe('O desconto do cupom BEMVINDO mudou de R$ 5,00 para R$ 4,00.');
  });
});

describe('calcularDesconto (seção 5.2)', () => {
  const fixo = { tipo: 'valor_fixo', valor: 500 } as const;

  it.each([
    [499, 499],
    [500, 500],
    [501, 500],
  ])('valor fixo de 500 com subtotal %i dá %i', (subtotal, desconto) => {
    expect(calcularDesconto(fixo, subtotal)).toBe(desconto);
  });

  it.each([
    [15, 3333, 499],
    [10, 1000, 100],
    [100, 2590, 2590],
    [1, 50, 0],
    [33, 1, 0],
    [50, 1001, 500],
  ])(
    'percentual de %i%% sobre %i dá %i, para baixo',
    (valor, subtotal, desconto) => {
      expect(calcularDesconto({ tipo: 'percentual', valor }, subtotal)).toBe(
        desconto,
      );
    },
  );

  it('o percentual entra na avaliação do cupom', () => {
    const cupom = com({
      subtotalMinimo: 0,
      desconto: { tipo: 'percentual', valor: 15 },
    });
    expect(semUsoDoCliente(cupom, 3333, AGORA)).toMatchObject({
      tipo: 'valido',
      desconto: 499,
    });
  });

  it('o desconto limitado ao subtotal vale também na avaliação', () => {
    const cupom = com({
      subtotalMinimo: 0,
      desconto: { tipo: 'valor_fixo', valor: 900 },
    });
    expect(semUsoDoCliente(cupom, 400, AGORA)).toMatchObject({ desconto: 400 });
  });
});
