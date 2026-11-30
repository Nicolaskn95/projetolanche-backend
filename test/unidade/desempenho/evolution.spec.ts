import { conferirEvolutionParada } from '../../desempenho/evolution';

describe('conferirEvolutionParada', () => {
  it('passa quando o container esta parado', async () => {
    expect(
      await conferirEvolutionParada(() => Promise.resolve('parado')),
    ).toEqual({
      ok: true,
    });
  });

  it('recusa quando o container esta rodando (regra de 28/11: nada de WhatsApp real)', async () => {
    const r = await conferirEvolutionParada(() => Promise.resolve('rodando'));
    expect(r).toEqual({
      ok: false,
      motivo:
        'A Evolution API esta rodando. Pare o container projetolanche-evolution-api-1 e rode de novo.',
    });
  });

  it('recusa quando nao consegue verificar, em vez de presumir parada', async () => {
    const r = await conferirEvolutionParada(() =>
      Promise.resolve('indisponivel'),
    );
    expect(r).toEqual({
      ok: false,
      motivo:
        'Nao foi possivel conferir que a Evolution API esta parada (docker indisponivel).',
    });
  });
});
