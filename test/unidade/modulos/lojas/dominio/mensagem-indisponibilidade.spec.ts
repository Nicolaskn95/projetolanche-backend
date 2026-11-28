import { mensagemIndisponibilidade } from '../../../../../src/modulos/lojas/dominio/mensagem-indisponibilidade';

/** 2026-11-20 é uma sexta-feira; 21:00 UTC = 18:00 em São Paulo. */
const fechadaAte = (instante: string | null) =>
  mensagemIndisponibilidade({
    recebendoPedidos: false,
    motivoIndisponibilidade: 'fechada',
    proximaAberturaEm: instante === null ? null : new Date(instante),
  });

describe('mensagemIndisponibilidade (LOJA_INDISPONIVEL, ARQUITETURA.md, seção 11.10, passo 4)', () => {
  it('loja recebendo pedidos: sem mensagem', () => {
    expect(
      mensagemIndisponibilidade({
        recebendoPedidos: true,
        motivoIndisponibilidade: null,
        proximaAberturaEm: null,
      }),
    ).toBeNull();
  });

  it('E2-9: loja sem endereço', () => {
    expect(
      mensagemIndisponibilidade({
        recebendoPedidos: false,
        motivoIndisponibilidade: 'sem_endereco',
        proximaAberturaEm: null,
      }),
    ).toBe('A loja ainda não está recebendo pedidos.');
  });

  it('RF24: loja pausada', () => {
    expect(
      mensagemIndisponibilidade({
        recebendoPedidos: false,
        motivoIndisponibilidade: 'pausada',
        proximaAberturaEm: null,
      }),
    ).toBe('A loja pausou o recebimento de pedidos.');
  });

  it('RF14: loja bloqueada, sem dizer a causa ao cliente', () => {
    expect(
      mensagemIndisponibilidade({
        recebendoPedidos: false,
        motivoIndisponibilidade: 'bloqueada',
        proximaAberturaEm: null,
      }),
    ).toBe('Esta loja não está recebendo pedidos no momento.');
  });

  it('RF20: fechada, com o dia e a hora da próxima abertura no fuso da loja', () => {
    expect(fechadaAte('2026-11-20T21:00:00.000Z')).toBe(
      'A loja está fechada agora. Abre sexta às 18:00.',
    );
  });

  it.each([
    ['2026-11-15T12:05:00.000Z', 'domingo às 09:05'],
    ['2026-11-16T23:30:00.000Z', 'segunda às 20:30'],
    ['2026-11-17T13:00:00.000Z', 'terça às 10:00'],
    ['2026-11-18T14:00:00.000Z', 'quarta às 11:00'],
    ['2026-11-19T15:00:00.000Z', 'quinta às 12:00'],
    ['2026-11-21T02:59:00.000Z', 'sexta às 23:59'],
    ['2026-11-21T03:00:00.000Z', 'sábado às 00:00'],
  ])(
    'dia da semana com acento e hora com dois dígitos: %s',
    (instante, abre) => {
      expect(fechadaAte(instante)).toBe(
        `A loja está fechada agora. Abre ${abre}.`,
      );
    },
  );

  it('fechada sem nenhuma faixa de horário: sem próxima abertura', () => {
    expect(fechadaAte(null)).toBe('A loja está fechada agora.');
  });
});
