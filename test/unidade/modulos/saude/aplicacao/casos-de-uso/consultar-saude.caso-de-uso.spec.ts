import { ConsultarSaude } from '../../../../../../src/modulos/saude/aplicacao/casos-de-uso/consultar-saude.caso-de-uso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { VerificadorComponenteFalso } from '../../../../../apoio/verificador-componente.falso';

const TEMPO_LIMITE_MS = 30;

function criar(
  mongodb = new VerificadorComponenteFalso(),
  redis = new VerificadorComponenteFalso(),
) {
  const relogio = new RelogioFixo(new Date('2026-11-14T22:30:00.000Z'));
  return new ConsultarSaude({ mongodb, redis }, relogio, TEMPO_LIMITE_MS);
}

describe('ConsultarSaude', () => {
  it('informa tudo operante quando os dois verificadores respondem', async () => {
    const saude = await criar().executar();

    expect(saude).toEqual({
      situacao: 'operante',
      componentes: {
        aplicacao: { situacao: 'operante' },
        mongodb: { situacao: 'operante' },
        redis: { situacao: 'operante' },
      },
      verificadoEm: '2026-11-14T22:30:00.000Z',
    });
  });

  it('marca o MongoDB como inoperante quando a verificação dele falha', async () => {
    const saude = await criar(
      new VerificadorComponenteFalso('falha'),
    ).executar();

    expect(saude.situacao).toBe('inoperante');
    expect(saude.componentes.mongodb.situacao).toBe('inoperante');
    expect(saude.componentes.redis.situacao).toBe('operante');
  });

  it('marca o Redis como inoperante quando ele não responde dentro do tempo limite', async () => {
    const inicio = Date.now();

    const saude = await criar(
      undefined,
      new VerificadorComponenteFalso('sem_resposta'),
    ).executar();

    expect(Date.now() - inicio).toBeLessThan(TEMPO_LIMITE_MS * 10);
    expect(saude.situacao).toBe('inoperante');
    expect(saude.componentes.redis.situacao).toBe('inoperante');
    expect(saude.componentes.mongodb.situacao).toBe('operante');
  });

  it('verifica de novo a cada consulta, sem guardar o resultado anterior', async () => {
    const redis = new VerificadorComponenteFalso('falha');
    const consulta = criar(undefined, redis);
    await consulta.executar();

    redis.passarA('operante');
    const saude = await consulta.executar();

    expect(saude.componentes.redis.situacao).toBe('operante');
    expect(redis.chamadas).toBe(2);
  });
});
