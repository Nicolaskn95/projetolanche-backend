import { saudeSaidaSchema } from '../../../../../src/contratos';
import { montarSaude } from '../../../../../src/modulos/saude/dominio/saude';

const instante = new Date('2026-11-14T22:30:00.000Z');

describe('montarSaude', () => {
  it('fica operante quando o MongoDB e o Redis estão operantes', () => {
    expect(
      montarSaude({ mongodb: 'operante', redis: 'operante' }, instante),
    ).toEqual({
      situacao: 'operante',
      componentes: {
        aplicacao: { situacao: 'operante' },
        mongodb: { situacao: 'operante' },
        redis: { situacao: 'operante' },
      },
      verificadoEm: '2026-11-14T22:30:00.000Z',
    });
  });

  it.each([
    ['mongodb', { mongodb: 'inoperante', redis: 'operante' }],
    ['redis', { mongodb: 'operante', redis: 'inoperante' }],
    ['os dois', { mongodb: 'inoperante', redis: 'inoperante' }],
  ] as const)(
    'fica inoperante quando %s falha, dizendo qual componente',
    (_caso, dependencias) => {
      const saude = montarSaude(dependencias, instante);

      expect(saude.situacao).toBe('inoperante');
      expect(saude.componentes.aplicacao.situacao).toBe('operante');
      expect(saude.componentes.mongodb.situacao).toBe(dependencias.mongodb);
      expect(saude.componentes.redis.situacao).toBe(dependencias.redis);
    },
  );

  it('produz uma saída válida pelo contrato', () => {
    const saude = montarSaude(
      { mongodb: 'inoperante', redis: 'operante' },
      instante,
    );

    expect(saudeSaidaSchema.safeParse(saude).success).toBe(true);
  });
});
