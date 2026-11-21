import type {
  DiaSemana,
  FaixaHorario,
  HorariosSemana,
} from '../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import {
  faixasSobrepostas,
  garantirHorariosSemSobreposicao,
  lojaAbertaEm,
  proximaAbertura,
} from '../../../../../src/modulos/lojas/dominio/horario-funcionamento';

/** Semana com os sete dias vazios, mais as faixas informadas ("HH:mm-HH:mm"). */
function semana(
  faixas: Partial<Record<DiaSemana, string[]>> = {},
): HorariosSemana {
  const faixa = (texto: string): FaixaHorario => {
    const [abertura, fechamento] = texto.split('-');
    return { abertura, fechamento };
  };
  const dia = (nome: DiaSemana) => (faixas[nome] ?? []).map(faixa);
  return {
    domingo: dia('domingo'),
    segunda: dia('segunda'),
    terca: dia('terca'),
    quarta: dia('quarta'),
    quinta: dia('quinta'),
    sexta: dia('sexta'),
    sabado: dia('sabado'),
  };
}

const TODOS_OS_DIAS: DiaSemana[] = [
  'domingo',
  'segunda',
  'terca',
  'quarta',
  'quinta',
  'sexta',
  'sabado',
];

/** Instante na hora local de São Paulo (UTC-3). Em novembro de 2026, o dia 13 é sexta-feira. */
const emSaoPaulo = (dataHora: string) => new Date(`${dataHora}:00-03:00`);

describe('lojaAbertaEm (RF23, fuso America/Sao_Paulo)', () => {
  const sextaAte22 = semana({ sexta: ['18:00-22:00'] });

  it.each([
    ['2026-11-13T18:00', true, 'no instante da abertura'],
    ['2026-11-13T21:00', true, 'dentro da faixa'],
    ['2026-11-13T21:59', true, 'no último minuto antes do fechamento'],
    ['2026-11-13T22:00', false, 'no instante exato do fechamento'],
    ['2026-11-13T17:59', false, 'antes da abertura'],
    ['2026-11-13T23:30', false, 'depois do fechamento'],
  ])('sexta 18:00 a 22:00, em %s: %s (%s)', (instante, aberta) => {
    expect(lojaAbertaEm(sextaAte22, emSaoPaulo(instante))).toBe(aberta);
  });

  it('usa a hora de São Paulo, não a UTC: 01:30 UTC de sábado é sexta 22:30 local', () => {
    const sextaAte23 = semana({ sexta: ['18:00-23:00'] });

    expect(lojaAbertaEm(sextaAte23, new Date('2026-11-14T01:30:00Z'))).toBe(
      true,
    );
    expect(lojaAbertaEm(sextaAte23, new Date('2026-11-14T02:30:00Z'))).toBe(
      false,
    );
  });

  describe('faixa que atravessa a meia-noite (sexta 18:00 a 02:00)', () => {
    const sextaAte2 = semana({ sexta: ['18:00-02:00'] });

    it.each([
      ['2026-11-13T23:59', true, 'sexta antes da meia-noite'],
      ['2026-11-14T00:00', true, 'sábado à meia-noite'],
      ['2026-11-14T01:30', true, 'sábado de madrugada, vista no dia seguinte'],
      ['2026-11-14T02:00', false, 'sábado no instante do fechamento'],
      ['2026-11-14T18:30', false, 'sábado à noite, dia sem faixa'],
      [
        '2026-11-13T01:00',
        false,
        'sexta de madrugada: a faixa é de sexta à noite',
      ],
    ])('em %s: %s (%s)', (instante, aberta) => {
      expect(lojaAbertaEm(sextaAte2, emSaoPaulo(instante))).toBe(aberta);
    });
  });

  it('sábado para domingo: a faixa de sábado continua no domingo', () => {
    const sabadoAte3 = semana({ sabado: ['20:00-03:00'] });

    expect(lojaAbertaEm(sabadoAte3, emSaoPaulo('2026-11-15T02:30'))).toBe(true);
    expect(lojaAbertaEm(sabadoAte3, emSaoPaulo('2026-11-15T03:00'))).toBe(
      false,
    );
  });

  it('dia sem faixa fica fechado o dia todo', () => {
    const soSexta = semana({ sexta: ['00:00-12:00', '12:00-00:00'] });

    for (const hora of ['00:00', '08:00', '12:00', '23:59']) {
      expect(lojaAbertaEm(soSexta, emSaoPaulo(`2026-11-16T${hora}`))).toBe(
        false,
      );
    }
  });

  it('conta os minutos da abertura e do fechamento', () => {
    const quebrada = semana({ quarta: ['18:30-21:45'] });

    expect(lojaAbertaEm(quebrada, emSaoPaulo('2026-11-18T18:15'))).toBe(false);
    expect(lojaAbertaEm(quebrada, emSaoPaulo('2026-11-18T18:30'))).toBe(true);
    expect(lojaAbertaEm(quebrada, emSaoPaulo('2026-11-18T21:44'))).toBe(true);
    expect(lojaAbertaEm(quebrada, emSaoPaulo('2026-11-18T21:45'))).toBe(false);
  });

  it('semana sem faixa nenhuma (loja recém-criada) fica fechada', () => {
    expect(lojaAbertaEm(semana(), emSaoPaulo('2026-11-13T12:00'))).toBe(false);
  });

  it('loja 24 horas com duas faixas emendadas fica aberta em qualquer minuto', () => {
    const vinteQuatroHoras = semana(
      Object.fromEntries(
        TODOS_OS_DIAS.map((dia) => [dia, ['00:00-12:00', '12:00-00:00']]),
      ),
    );

    for (const instante of [
      '2026-11-15T00:00',
      '2026-11-15T11:59',
      '2026-11-15T12:00',
      '2026-11-15T23:59',
      '2026-11-14T23:59',
      '2026-11-16T00:00',
    ]) {
      expect(lojaAbertaEm(vinteQuatroHoras, emSaoPaulo(instante))).toBe(true);
    }
  });

  it('olha só o dia certo: faixa de segunda não abre a loja na terça', () => {
    const segunda = semana({ segunda: ['10:00-14:00'] });

    expect(lojaAbertaEm(segunda, emSaoPaulo('2026-11-16T11:00'))).toBe(true);
    expect(lojaAbertaEm(segunda, emSaoPaulo('2026-11-17T11:00'))).toBe(false);
    expect(lojaAbertaEm(segunda, emSaoPaulo('2026-11-15T11:00'))).toBe(false);
  });
});

describe('faixasSobrepostas (RF23)', () => {
  it.each<[string, Partial<Record<DiaSemana, string[]>>]>([
    [
      'faixas separadas no mesmo dia',
      { sexta: ['11:00-14:00', '18:00-22:00'] },
    ],
    [
      'faixas emendadas no mesmo dia',
      { sexta: ['11:00-14:00', '14:00-18:00'] },
    ],
    [
      'faixa da véspera que termina quando a do dia abre',
      {
        sexta: ['18:00-02:00'],
        sabado: ['02:00-05:00'],
      },
    ],
    [
      'mesmo horário em dias diferentes',
      {
        segunda: ['10:00-12:00'],
        quarta: ['10:00-12:00'],
      },
    ],
    [
      'sábado à noite e domingo depois do fechamento',
      {
        sabado: ['20:00-03:00'],
        domingo: ['03:00-10:00'],
      },
    ],
    ['semana vazia', {}],
  ])('não acusa nada com %s', (_caso, faixas) => {
    expect(faixasSobrepostas(semana(faixas))).toEqual([]);
  });

  it('loja 24 horas com duas faixas emendadas em todos os dias não se sobrepõe', () => {
    const vinteQuatroHoras = semana(
      Object.fromEntries(
        TODOS_OS_DIAS.map((dia) => [dia, ['00:00-12:00', '12:00-00:00']]),
      ),
    );

    expect(faixasSobrepostas(vinteQuatroHoras)).toEqual([]);
  });

  it('acusa as duas faixas que se cruzam no mesmo dia', () => {
    expect(
      faixasSobrepostas(semana({ sexta: ['11:00-15:00', '14:00-18:00'] })),
    ).toEqual([
      { dia: 'sexta', indice: 0 },
      { dia: 'sexta', indice: 1 },
    ]);
  });

  it('acusa a faixa contida em outra, e só as faixas em conflito', () => {
    expect(
      faixasSobrepostas(
        semana({ quinta: ['08:00-09:00', '10:00-20:00', '12:00-13:00'] }),
      ),
    ).toEqual([
      { dia: 'quinta', indice: 1 },
      { dia: 'quinta', indice: 2 },
    ]);
  });

  it('acusa cada faixa uma vez só, mesmo em conflito com várias', () => {
    expect(
      faixasSobrepostas(
        semana({ sexta: ['10:00-20:00', '11:00-12:00', '13:00-14:00'] }),
      ),
    ).toEqual([
      { dia: 'sexta', indice: 0 },
      { dia: 'sexta', indice: 1 },
      { dia: 'sexta', indice: 2 },
    ]);
  });

  it('acusa faixas que se cruzam por poucos minutos', () => {
    expect(
      faixasSobrepostas(semana({ sexta: ['18:00-21:30', '21:15-23:00'] })),
    ).toEqual([
      { dia: 'sexta', indice: 0 },
      { dia: 'sexta', indice: 1 },
    ]);
  });

  it('acusa faixas iguais', () => {
    expect(
      faixasSobrepostas(semana({ terca: ['18:00-22:00', '18:00-22:00'] })),
    ).toEqual([
      { dia: 'terca', indice: 0 },
      { dia: 'terca', indice: 1 },
    ]);
  });

  it('acusa a faixa da véspera que atravessa a meia-noite e a do dia seguinte', () => {
    expect(
      faixasSobrepostas(
        semana({ sexta: ['18:00-02:00'], sabado: ['01:00-05:00'] }),
      ),
    ).toEqual([
      { dia: 'sexta', indice: 0 },
      { dia: 'sabado', indice: 0 },
    ]);
  });

  it('acusa sábado que atravessa a meia-noite contra o domingo', () => {
    expect(
      faixasSobrepostas(
        semana({ sabado: ['20:00-03:00'], domingo: ['02:00-04:00'] }),
      ),
    ).toEqual([
      { dia: 'domingo', indice: 0 },
      { dia: 'sabado', indice: 0 },
    ]);
  });

  it('acusa duas faixas do mesmo dia que atravessam a meia-noite', () => {
    expect(
      faixasSobrepostas(semana({ sexta: ['22:00-02:00', '23:00-01:00'] })),
    ).toEqual([
      { dia: 'sexta', indice: 0 },
      { dia: 'sexta', indice: 1 },
    ]);
  });

  it('acusa a faixa do dia que começa antes da faixa da véspera terminar, sem acusar a outra do dia', () => {
    expect(
      faixasSobrepostas(
        semana({
          quarta: ['19:00-01:00'],
          quinta: ['00:30-03:00', '11:00-14:00'],
        }),
      ),
    ).toEqual([
      { dia: 'quarta', indice: 0 },
      { dia: 'quinta', indice: 0 },
    ]);
  });
});

describe('garantirHorariosSemSobreposicao', () => {
  it('aceita horários sem sobreposição', () => {
    expect(() =>
      garantirHorariosSemSobreposicao(
        semana({ sexta: ['11:00-14:00', '18:00-02:00'] }),
      ),
    ).not.toThrow();
  });

  it('recusa com HORARIOS_SOBREPOSTOS e um detalhe por faixa em conflito, no caminho da entrada', () => {
    let erro: unknown;
    try {
      garantirHorariosSemSobreposicao(
        semana({
          sexta: ['18:00-02:00'],
          sabado: ['11:00-14:00', '01:00-05:00'],
        }),
      );
    } catch (e) {
      erro = e;
    }

    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect(erro).toMatchObject({
      codigo: 'HORARIOS_SOBREPOSTOS',
      message:
        'Há faixas de horário que se sobrepõem. Ajuste as faixas destacadas.',
      detalhes: [
        {
          campo: 'horarios.sexta.0',
          mensagem: 'Esta faixa se sobrepõe a outra faixa.',
        },
        {
          campo: 'horarios.sabado.1',
          mensagem: 'Esta faixa se sobrepõe a outra faixa.',
        },
      ],
    });
  });
});

describe('proximaAbertura (RF20, fuso America/Sao_Paulo)', () => {
  const proxima = (horarios: HorariosSemana, instante: string) =>
    proximaAbertura(horarios, emSaoPaulo(instante));

  it('é a faixa de hoje que ainda vai abrir', () => {
    expect(
      proxima(
        semana({ sexta: ['11:00-14:00', '18:00-22:00'] }),
        '2026-11-13T15:00',
      ),
    ).toEqual(emSaoPaulo('2026-11-13T18:00'));
  });

  it('é a primeira faixa de hoje quando nenhuma abriu ainda, e não a seguinte', () => {
    expect(
      proxima(
        semana({ sexta: ['18:00-22:00', '11:00-14:00'] }),
        '2026-11-13T08:00',
      ),
    ).toEqual(emSaoPaulo('2026-11-13T11:00'));
  });

  it('é amanhã quando a de hoje já fechou', () => {
    expect(
      proxima(
        semana({ sexta: ['18:00-22:00'], sabado: ['17:00-23:00'] }),
        '2026-11-13T22:00',
      ),
    ).toEqual(emSaoPaulo('2026-11-14T17:00'));
  });

  it('às 03:00 de sábado, depois da faixa de sexta 18:00 a 02:00, é a de sábado', () => {
    expect(
      proxima(
        semana({ sexta: ['18:00-02:00'], sabado: ['18:00-02:00'] }),
        '2026-11-14T03:00',
      ),
    ).toEqual(emSaoPaulo('2026-11-14T18:00'));
  });

  it('de sábado para domingo, dando a volta na semana', () => {
    expect(
      proxima(
        semana({ domingo: ['10:00-14:00'], sabado: ['18:00-23:00'] }),
        '2026-11-14T23:30',
      ),
    ).toEqual(emSaoPaulo('2026-11-15T10:00'));
  });

  it('pode ser daqui a seis dias', () => {
    expect(
      proxima(semana({ quinta: ['18:00-22:00'] }), '2026-11-13T09:00'),
    ).toEqual(emSaoPaulo('2026-11-19T18:00'));
  });

  it('no instante exato da abertura a loja está aberta, e a próxima é a da semana seguinte', () => {
    const sexta = semana({ sexta: ['18:00-22:00'] });

    expect(lojaAbertaEm(sexta, emSaoPaulo('2026-11-13T18:00'))).toBe(true);
    expect(proxima(sexta, '2026-11-13T18:00')).toEqual(
      emSaoPaulo('2026-11-20T18:00'),
    );
  });

  it('um minuto antes da abertura, é a abertura de hoje', () => {
    expect(
      proxima(semana({ sexta: ['18:00-22:00'] }), '2026-11-13T17:59'),
    ).toEqual(emSaoPaulo('2026-11-13T18:00'));
  });

  it('conta a partir do minuto do instante, sem levar os segundos para a abertura', () => {
    expect(
      proximaAbertura(
        semana({ sexta: ['18:00-22:00'] }),
        new Date('2026-11-13T17:59:42.500-03:00'),
      ),
    ).toEqual(emSaoPaulo('2026-11-13T18:00'));
  });

  it('usa a hora de São Paulo, não a UTC', () => {
    expect(
      proximaAbertura(
        semana({ sabado: ['10:00-14:00'] }),
        new Date('2026-11-14T02:00:00.000Z'),
      ),
    ).toEqual(new Date('2026-11-14T13:00:00.000Z'));
  });

  it('loja sem nenhuma faixa não tem próxima abertura', () => {
    expect(proxima(semana(), '2026-11-13T15:00')).toBeNull();
  });
});
