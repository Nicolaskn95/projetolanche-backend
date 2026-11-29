import {
  avisoDeVencimento,
  inicioSemPagamento,
  semPagamento,
  situacaoDaLoja,
} from '../../../../../src/modulos/assinaturas/dominio/situacao-da-loja';

const MS = 1;
const DIA = 24 * 60 * 60 * 1000;

const mais = (instante: Date, ms: number) => new Date(instante.getTime() + ms);

/** Fim do teste no meio da tarde de 10/12/2026 em São Paulo. */
const FIM_TESTE = new Date('2026-12-10T15:30:00.000-03:00');
/** 00:00 de São Paulo do dia seguinte ao fim do teste (E6-12 (b)). */
const INICIO_SEM_PAGAMENTO_TESTE = new Date('2026-12-11T00:00:00.000-03:00');
const BLOQUEIO_TESTE = mais(FIM_TESTE, 3 * DIA);

/** Mensalidade paga: o vencimento avançou para 10/01/2027. */
const VENCIMENTO_PAGO = new Date('2027-01-10T15:30:00.000-03:00');
const INICIO_SEM_PAGAMENTO_PAGO = new Date('2027-01-11T00:00:00.000-03:00');
const BLOQUEIO_PAGO = mais(VENCIMENTO_PAGO, 3 * DIA);

const EM_TESTE = { fimTeste: FIM_TESTE, vencimentoEm: FIM_TESTE };
const PAGA = { fimTeste: FIM_TESTE, vencimentoEm: VENCIMENTO_PAGO };

describe('inicioSemPagamento (E6-12 (b))', () => {
  it.each([
    ['no meio da tarde', FIM_TESTE],
    ['1 ms antes da meia-noite', new Date('2026-12-10T23:59:59.999-03:00')],
    [
      'à noite, quando em UTC já é o dia seguinte',
      new Date('2026-12-10T22:00:00.000-03:00'),
    ],
    ['à meia-noite exata', new Date('2026-12-10T00:00:00.000-03:00')],
  ])('vencimento %s: 00:00 de São Paulo do dia seguinte', (_, vencimentoEm) => {
    expect(inicioSemPagamento(vencimentoEm)).toEqual(
      INICIO_SEM_PAGAMENTO_TESTE,
    );
  });
});

describe('situacaoDaLoja (seção 11.37, RF32, RF33, E6-1 (a), E6-12 (b))', () => {
  it.each([
    ['1 ms antes do fim do teste', mais(FIM_TESTE, -MS), 'teste'],
    [
      'no fim do teste (linha 4: até as 00:00 do dia seguinte)',
      FIM_TESTE,
      'teste',
    ],
    ['1 ms depois do fim do teste', mais(FIM_TESTE, MS), 'teste'],
    [
      '1 ms antes das 00:00 do dia seguinte',
      mais(INICIO_SEM_PAGAMENTO_TESTE, -MS),
      'teste',
    ],
    ['às 00:00 do dia seguinte', INICIO_SEM_PAGAMENTO_TESTE, 'inadimplente'],
    ['1 ms antes do bloqueio', mais(BLOQUEIO_TESTE, -MS), 'inadimplente'],
    ['no bloqueio', BLOQUEIO_TESTE, 'bloqueada'],
    ['1 ms depois do bloqueio', mais(BLOQUEIO_TESTE, MS), 'bloqueada'],
  ])('teste vencido sem pagamento, %s: %s', (_, instante, esperada) => {
    expect(situacaoDaLoja(EM_TESTE, false, instante)).toBe(esperada);
  });

  it.each([
    [
      '1 ms antes do fim do teste: assinar não encerra o teste',
      mais(FIM_TESTE, -MS),
      'teste',
    ],
    [
      'no fim do teste, com o vencimento já avançado pelo pagamento',
      FIM_TESTE,
      'ativa',
    ],
    ['1 ms depois do fim do teste', mais(FIM_TESTE, MS), 'ativa'],
    ['1 ms antes do vencimento', mais(VENCIMENTO_PAGO, -MS), 'ativa'],
    ['no vencimento (linha 4)', VENCIMENTO_PAGO, 'ativa'],
    ['1 ms depois do vencimento (linha 4)', mais(VENCIMENTO_PAGO, MS), 'ativa'],
    [
      '1 ms antes das 00:00 do dia seguinte',
      mais(INICIO_SEM_PAGAMENTO_PAGO, -MS),
      'ativa',
    ],
    ['às 00:00 do dia seguinte', INICIO_SEM_PAGAMENTO_PAGO, 'inadimplente'],
    ['1 ms antes do bloqueio', mais(BLOQUEIO_PAGO, -MS), 'inadimplente'],
    ['no bloqueio', BLOQUEIO_PAGO, 'bloqueada'],
    ['1 ms depois do bloqueio', mais(BLOQUEIO_PAGO, MS), 'bloqueada'],
  ])('mensalidade paga até o vencimento, %s: %s', (_, instante, esperada) => {
    expect(situacaoDaLoja(PAGA, false, instante)).toBe(esperada);
  });

  it.each([
    ['no teste', EM_TESTE, mais(FIM_TESTE, -MS)],
    ['com a mensalidade paga', PAGA, mais(VENCIMENTO_PAGO, -MS)],
    ['sem pagamento', EM_TESTE, mais(INICIO_SEM_PAGAMENTO_TESTE, MS)],
    [
      'depois do bloqueio por falta de pagamento',
      EM_TESTE,
      mais(BLOQUEIO_TESTE, MS),
    ],
  ])(
    'bloqueio pelo Super Admin vence tudo (%s): bloqueada',
    (_, datas, instante) => {
      expect(situacaoDaLoja(datas, true, instante)).toBe('bloqueada');
    },
  );
});

describe('semPagamento (E6-8 (a), E6-12 (b))', () => {
  it.each([
    [
      '1 ms antes das 00:00 do dia seguinte ao vencimento',
      mais(INICIO_SEM_PAGAMENTO_PAGO, -MS),
      false,
    ],
    ['às 00:00 do dia seguinte ao vencimento', INICIO_SEM_PAGAMENTO_PAGO, true],
    ['depois do bloqueio', mais(BLOQUEIO_PAGO, MS), true],
  ])('%s: %s', (_, instante, esperado) => {
    expect(semPagamento(PAGA, instante)).toBe(esperado);
  });
});

describe('avisoDeVencimento (E6-8 (a): um e-mail por vencimento)', () => {
  const semAviso = { ...EM_TESTE, avisoVencimentoEm: null };

  it('teste vencido sem pagamento e sem aviso: teste_vencido, com a data do bloqueio', () => {
    expect(avisoDeVencimento(semAviso, INICIO_SEM_PAGAMENTO_TESTE)).toEqual({
      tipo: 'teste_vencido',
      vencimentoEm: FIM_TESTE,
      bloqueioEm: BLOQUEIO_TESTE,
    });
  });

  it('mensalidade não paga e aviso do vencimento anterior: mensalidade_nao_paga', () => {
    const assinatura = { ...PAGA, avisoVencimentoEm: FIM_TESTE };

    expect(avisoDeVencimento(assinatura, INICIO_SEM_PAGAMENTO_PAGO)).toEqual({
      tipo: 'mensalidade_nao_paga',
      vencimentoEm: VENCIMENTO_PAGO,
      bloqueioEm: BLOQUEIO_PAGO,
    });
  });

  it('o aviso deste vencimento já foi mandado: nenhum outro', () => {
    const assinatura = {
      ...PAGA,
      avisoVencimentoEm: new Date(VENCIMENTO_PAGO),
    };

    expect(avisoDeVencimento(assinatura, mais(BLOQUEIO_PAGO, MS))).toBeNull();
  });

  it('antes das 00:00 do dia seguinte ao vencimento: nenhum', () => {
    expect(
      avisoDeVencimento(semAviso, mais(INICIO_SEM_PAGAMENTO_TESTE, -MS)),
    ).toBeNull();
  });
});
