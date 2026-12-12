import { GeocodificacaoIndisponivel } from '../../../../../../src/modulos/entregas/infraestrutura/saida/geocodificacao.indisponivel';
import { MedicaoRotaIndisponivel } from '../../../../../../src/modulos/entregas/infraestrutura/saida/medicao-rota.indisponivel';

const PONTO = { latitude: -23.55052, longitude: -46.63331 };

describe('adaptadores "indisponível" dos serviços de mapas (URL vazia, S6-5)', () => {
  it('a geocodificação responde indisponível nas duas direções', async () => {
    const geocodificacao = new GeocodificacaoIndisponivel();

    expect(await geocodificacao.localizar({ cidade: 'São Paulo' })).toEqual({
      situacao: 'indisponivel',
    });
    expect(await geocodificacao.enderecoDe(PONTO)).toEqual({
      situacao: 'indisponivel',
    });
  });

  it('a medição de rota responde indisponível (null)', async () => {
    expect(
      await new MedicaoRotaIndisponivel().distanciaMetros(PONTO, PONTO),
    ).toBeNull();
  });
});
