import {
  converterLocalizacao,
  converterRota,
  NOME_DO_ESTADO,
} from '../../../../../../src/modulos/entregas/infraestrutura/saida/respostas-geoapify';
import { UFS } from '../../../../../../src/contratos';
import {
  buscaPrecisa,
  buscaVazia,
  rotaDe,
} from '../../../../../apoio/respostas-geoapify';

describe('conversão das respostas do Geoapify (S6-15)', () => {
  describe('busca de endereço', () => {
    it.each([
      [1, 1],
      [0.9, 0.9],
    ])('rua %s e número %s conferidos: ponto preciso', (rua, numero) => {
      expect(converterLocalizacao(buscaPrecisa(rua, numero))).toEqual({
        situacao: 'achado',
        coordenadas: { latitude: -23.55052, longitude: -46.63331 },
        preciso: true,
      });
    });

    it.each([
      ['número inexistente na rua', 1, 0],
      ['rua trocada por outra', 0.33, 1],
      ['rua quase igual', 0.89, 1],
      ['número vizinho', 1, 0.89],
    ])('%s é aproximado, mesmo com full_match', (_caso, rua, numero) => {
      expect(converterLocalizacao(buscaPrecisa(rua, numero))).toMatchObject({
        situacao: 'achado',
        preciso: false,
      });
    });

    it('endereço sem número (sem a confiança do prédio) é aproximado', () => {
      const corpo = JSON.stringify({
        results: [{ lat: 1, lon: 2, rank: { confidence_street_level: 1 } }],
      });
      expect(converterLocalizacao(corpo)).toMatchObject({ preciso: false });
    });

    it('sem as confianças é aproximado', () => {
      const corpo = JSON.stringify({ results: [{ lat: 1, lon: 2 }] });
      expect(converterLocalizacao(corpo)).toEqual({
        situacao: 'achado',
        coordenadas: { latitude: 1, longitude: 2 },
        preciso: false,
      });
    });

    it('lista vazia é não encontrado', () => {
      expect(converterLocalizacao(buscaVazia)).toEqual({
        situacao: 'nao_encontrado',
      });
    });

    it.each([
      'não é json',
      '{}',
      '{"results":[{"lat":"x","lon":1}]}',
      '{"results":[{"lat":91,"lon":1}]}',
      '{"results":[{"lat":1,"lon":181}]}',
    ])('corpo ilegível ou fora do mapa (%s) é indisponível', (corpo) => {
      expect(converterLocalizacao(corpo)).toEqual({
        situacao: 'indisponivel',
      });
    });
  });

  describe('rota', () => {
    it('devolve a distância da primeira rota', () => {
      expect(converterRota(rotaDe(1234.5))).toBe(1234.5);
      expect(converterRota(rotaDe(0))).toBe(0);
    });

    it.each([
      '{"results":[]}',
      '{"results":[{}]}',
      '{"results":[{"distance":-1}]}',
      '{"results":[{"distance":"10"}]}',
      '[]',
      'quebrado{',
    ])('sem rota ou ilegível (%s) é null', (corpo) => {
      expect(converterRota(corpo)).toBeNull();
    });
  });

  it('a tabela de estados cobre as 27 UFs', () => {
    expect(Object.keys(NOME_DO_ESTADO).sort()).toEqual([...UFS].sort());
  });
});
