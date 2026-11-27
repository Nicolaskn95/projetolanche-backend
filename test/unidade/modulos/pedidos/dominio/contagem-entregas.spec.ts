import {
  contagemDoPeriodo,
  intervaloDoPeriodo,
} from '../../../../../src/modulos/pedidos/dominio/contagem-entregas';

describe('intervaloDoPeriodo (E4-4 a, fuso America/Sao_Paulo)', () => {
  it('um único dia vai de 00:00 de São Paulo até 00:00 do dia seguinte, exclusivo', () => {
    expect(intervaloDoPeriodo('2026-11-20', '2026-11-20')).toEqual({
      inicioUtc: new Date('2026-11-20T03:00:00.000Z'),
      fimExclusivoUtc: new Date('2026-11-21T03:00:00.000Z'),
    });
  });

  it('vários dias terminam no início do dia seguinte ao último', () => {
    expect(intervaloDoPeriodo('2026-11-01', '2026-11-30')).toEqual({
      inicioUtc: new Date('2026-11-01T03:00:00.000Z'),
      fimExclusivoUtc: new Date('2026-12-01T03:00:00.000Z'),
    });
  });

  it('o último dia do ano passa para o ano seguinte', () => {
    expect(
      intervaloDoPeriodo('2026-12-31', '2026-12-31').fimExclusivoUtc,
    ).toEqual(new Date('2027-01-01T03:00:00.000Z'));
  });
});

describe('contagemDoPeriodo (RF28, E4-5 a)', () => {
  const ZE = { id: 'e-1', nome: 'Zé', ativo: true };
  const LU = { id: 'e-2', nome: 'Lu', ativo: false };

  it('mantém a ordem dos entregadores e preenche 0 para quem não concluiu entrega', () => {
    expect(
      contagemDoPeriodo(
        '2026-11-20',
        '2026-11-21',
        [ZE, LU],
        [{ entregadorId: 'e-2', entregasConcluidas: 3 }],
      ),
    ).toEqual({
      dataInicio: '2026-11-20',
      dataFim: '2026-11-21',
      entregadores: [
        { entregadorId: 'e-1', nome: 'Zé', ativo: true, entregasConcluidas: 0 },
        {
          entregadorId: 'e-2',
          nome: 'Lu',
          ativo: false,
          entregasConcluidas: 3,
        },
      ],
    });
  });

  it('ignora total de entregador que não está no cadastro da loja', () => {
    expect(
      contagemDoPeriodo(
        '2026-11-20',
        '2026-11-20',
        [ZE],
        [{ entregadorId: 'outro', entregasConcluidas: 9 }],
      ).entregadores,
    ).toEqual([
      { entregadorId: 'e-1', nome: 'Zé', ativo: true, entregasConcluidas: 0 },
    ]);
  });

  it('loja sem entregadores devolve lista vazia', () => {
    expect(contagemDoPeriodo('2026-11-20', '2026-11-20', [], [])).toEqual({
      dataInicio: '2026-11-20',
      dataFim: '2026-11-20',
      entregadores: [],
    });
  });
});
