import type {
  EnderecoLoja,
  HorariosSemana,
  SituacaoLoja,
} from '../../../../../src/contratos';
import { disponibilidadeParaPedidos } from '../../../../../src/modulos/lojas/dominio/disponibilidade';

const ENDERECO: EnderecoLoja = {
  cep: '01310100',
  logradouro: 'Avenida Paulista',
  numero: '1000',
  complemento: null,
  bairro: 'Bela Vista',
  cidade: 'São Paulo',
  uf: 'SP',
};

/** Aberta só na sexta, das 18:00 às 22:00. */
const SEXTA_18_22: HorariosSemana = {
  domingo: [],
  segunda: [],
  terca: [],
  quarta: [],
  quinta: [],
  sexta: [{ abertura: '18:00', fechamento: '22:00' }],
  sabado: [],
};

/** Em novembro de 2026, o dia 13 é sexta-feira (São Paulo, UTC-3). */
const SEXTA_19H = new Date('2026-11-13T19:00:00-03:00');
const SEXTA_15H = new Date('2026-11-13T15:00:00-03:00');
const SEXTA_18H = new Date('2026-11-13T18:00:00-03:00');

const loja = (
  alteracoes: {
    endereco?: EnderecoLoja | null;
    pausada?: boolean;
    situacao?: SituacaoLoja;
  } = {},
) => ({
  endereco: ENDERECO,
  pausada: false,
  horarios: SEXTA_18_22,
  situacao: 'ativa' as SituacaoLoja,
  ...alteracoes,
});

const RECEBENDO = {
  recebendoPedidos: true,
  motivoIndisponibilidade: null,
  proximaAberturaEm: null,
};
const PAUSADA = {
  recebendoPedidos: false,
  motivoIndisponibilidade: 'pausada',
  proximaAberturaEm: null,
};
const SEM_ENDERECO = {
  recebendoPedidos: false,
  motivoIndisponibilidade: 'sem_endereco',
  proximaAberturaEm: null,
};

describe('disponibilidadeParaPedidos (RF20, RF24, E2-9)', () => {
  it('aberta, sem pausa e com endereço: recebe pedidos, sem motivo nem próxima abertura', () => {
    expect(disponibilidadeParaPedidos(loja(), SEXTA_19H)).toEqual(RECEBENDO);
  });

  it('recebe pedidos desde o instante exato da abertura', () => {
    expect(disponibilidadeParaPedidos(loja(), SEXTA_18H)).toEqual(RECEBENDO);
  });

  it('fechada: motivo fechada, com a próxima abertura', () => {
    expect(disponibilidadeParaPedidos(loja(), SEXTA_15H)).toEqual({
      recebendoPedidos: false,
      motivoIndisponibilidade: 'fechada',
      proximaAberturaEm: SEXTA_18H,
    });
  });

  it('fechada e sem nenhuma faixa de horário: motivo fechada, sem próxima abertura', () => {
    const semHorario = { ...loja(), horarios: { ...SEXTA_18_22, sexta: [] } };

    expect(disponibilidadeParaPedidos(semHorario, SEXTA_19H)).toEqual({
      recebendoPedidos: false,
      motivoIndisponibilidade: 'fechada',
      proximaAberturaEm: null,
    });
  });

  it.each([
    ['dentro do horário', SEXTA_19H],
    ['fora do horário', SEXTA_15H],
  ])('pausada %s: motivo pausada, sem próxima abertura', (_, instante) => {
    expect(
      disponibilidadeParaPedidos(loja({ pausada: true }), instante),
    ).toEqual(PAUSADA);
  });

  it.each([
    ['aberta e sem pausa', false, SEXTA_19H],
    ['pausada', true, SEXTA_19H],
    ['fechada', false, SEXTA_15H],
    ['pausada e fechada', true, SEXTA_15H],
  ])(
    'sem endereço vence os outros motivos (%s): sem_endereco, sem próxima abertura',
    (_, pausada, instante) => {
      expect(
        disponibilidadeParaPedidos(loja({ endereco: null, pausada }), instante),
      ).toEqual(SEM_ENDERECO);
    },
  );

  it.each([
    ['aberta e sem pausa', null, false, SEXTA_19H],
    ['sem endereço', undefined, false, SEXTA_19H],
    ['pausada e fechada', null, true, SEXTA_15H],
  ])(
    'RF33, RF14: loja bloqueada vence os outros motivos (%s): bloqueada, sem próxima abertura',
    (_, semEndereco, pausada, instante) => {
      const bloqueada = loja({
        situacao: 'bloqueada',
        pausada,
        ...(semEndereco === undefined ? { endereco: null } : {}),
      });

      expect(disponibilidadeParaPedidos(bloqueada, instante)).toEqual({
        recebendoPedidos: false,
        motivoIndisponibilidade: 'bloqueada',
        proximaAberturaEm: null,
      });
    },
  );

  it.each(['teste', 'ativa', 'inadimplente'] as const)(
    'E6-1 (a): loja %s recebe pedidos normalmente',
    (situacao) => {
      expect(disponibilidadeParaPedidos(loja({ situacao }), SEXTA_19H)).toEqual(
        RECEBENDO,
      );
    },
  );
});
