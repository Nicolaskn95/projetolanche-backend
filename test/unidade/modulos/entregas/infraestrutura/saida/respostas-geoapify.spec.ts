import {
  converterLocalizacao,
  converterReversa,
  converterRota,
  NOME_DO_ESTADO,
} from '../../../../../../src/modulos/entregas/infraestrutura/saida/respostas-geoapify';
import { UFS } from '../../../../../../src/contratos';
import {
  buscaPrecisa,
  buscaVazia,
  reversaCompleta,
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

  describe('geocodificação reversa', () => {
    it('converte o endereço completo', () => {
      expect(converterReversa(reversaCompleta)).toEqual({
        situacao: 'achado',
        endereco: {
          cep: '01001000',
          logradouro: 'Praça da Sé',
          numero: '100',
          bairro: 'Sé',
          cidade: 'São Paulo',
          uf: 'SP',
        },
      });
    });

    it('número com letra vira null; UF vem pelo nome do estado', () => {
      const corpo = JSON.stringify({
        results: [{ housenumber: '10A', state: 'Bahia' }],
      });
      expect(converterReversa(corpo)).toEqual({
        situacao: 'achado',
        endereco: {
          cep: null,
          logradouro: null,
          numero: null,
          bairro: null,
          cidade: null,
          uf: 'BA',
        },
      });
    });

    it.each([
      ['01001-000', '01001000'],
      ['01001000', '01001000'],
      ['01001', null],
      ['x01001-000', null],
      ['01001-0001', null],
    ])('CEP %s do provedor vira %s', (postcode, cep) => {
      expect(
        converterReversa(JSON.stringify({ results: [{ postcode }] })),
      ).toMatchObject({ endereco: { cep } });
    });

    it('a cidade repetida no lugar do bairro não vale como bairro', () => {
      const de = (campos: object) =>
        converterReversa(
          JSON.stringify({ results: [{ city: 'Sorocaba', ...campos }] }),
        );
      expect(de({ district: 'Sorocaba' })).toMatchObject({
        endereco: { bairro: null, cidade: 'Sorocaba' },
      });
      expect(de({ district: 'Sorocaba', quarter: 'Q' })).toMatchObject({
        endereco: { bairro: 'Q' },
      });
    });

    it('bairro cai para distrito e depois para quarteirão', () => {
      const de = (campos: object) =>
        converterReversa(JSON.stringify({ results: [campos] }));
      expect(de({ district: 'D', quarter: 'Q' })).toMatchObject({
        endereco: { bairro: 'D' },
      });
      expect(de({ quarter: 'Q' })).toMatchObject({ endereco: { bairro: 'Q' } });
    });

    it('UF desconhecida (código ou nome) vira null', () => {
      const corpo = JSON.stringify({
        results: [{ state_code: 'XX', state: 'Outro lugar' }],
      });
      expect(converterReversa(corpo)).toMatchObject({
        endereco: { uf: null },
      });
    });

    it('campo com tipo errado vira null, sem derrubar a resposta', () => {
      const corpo = JSON.stringify({ results: [{ city: 12, street: '  ' }] });
      expect(converterReversa(corpo)).toMatchObject({
        endereco: { cidade: null, logradouro: null },
      });
    });

    it('vazio é não encontrado e ilegível é indisponível', () => {
      expect(converterReversa(buscaVazia)).toEqual({
        situacao: 'nao_encontrado',
      });
      expect(converterReversa('<html>')).toEqual({ situacao: 'indisponivel' });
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
