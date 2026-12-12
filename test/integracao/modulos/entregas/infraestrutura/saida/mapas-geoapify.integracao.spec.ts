import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { App } from 'supertest/types';

import { CONEXAO_REDIS } from '../../../../../../src/compartilhado/filas/conexao-redis';
import {
  GEOCODIFICACAO_ENDERECO,
  type GeocodificacaoEndereco,
} from '../../../../../../src/modulos/entregas/aplicacao/portas/geocodificacao-endereco.porta';
import {
  MEDICAO_ROTA,
  type MedicaoRota,
} from '../../../../../../src/modulos/entregas/aplicacao/portas/medicao-rota.porta';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { subirMapasSimulado } from '../../../../../apoio/mapas-simulado';
import {
  buscaPrecisa,
  buscaVazia,
  PRACA_DA_LIBERDADE,
  PRACA_SE,
  reversaCompleta,
  rotaDe,
} from '../../../../../apoio/respostas-geoapify';

const CHAVE = 'CHAVE-FALSA-DE-TESTE';
const BUSCA = '/v1/geocode/search';
const REVERSA = '/v1/geocode/reverse';
const ROTA = '/v1/routing';
const ENDERECO = { cidade: 'Cidade Fictícia Integração', uf: 'SP' };

describe('mapas pelo Geoapify simulado (S6-15, S6-16; aplicação inteira, Redis de teste)', () => {
  let mapas: Awaited<ReturnType<typeof subirMapasSimulado>>;
  let app: INestApplication<App>;
  let redis: Redis;
  let geocodificacao: GeocodificacaoEndereco;
  let rota: MedicaoRota;
  let registros: jest.SpyInstance[];

  const texto = (): string =>
    JSON.stringify(registros.map((espiao) => espiao.mock.calls as unknown[]));

  async function limparCache(): Promise<void> {
    const chaves = await redis.keys('mapa:*');
    if (chaves.length > 0) await redis.del(...chaves);
  }

  beforeAll(async () => {
    mapas = await subirMapasSimulado();
    const servico = { url: mapas.url, chave: CHAVE };
    app = await subirAplicacao({ geocodificacao: servico, rotas: servico });
    redis = app.get<Redis>(CONEXAO_REDIS);
    geocodificacao = app.get<GeocodificacaoEndereco>(GEOCODIFICACAO_ENDERECO);
    rota = app.get<MedicaoRota>(MEDICAO_ROTA);
  });

  afterAll(async () => {
    await limparCache();
    await app.close();
    await mapas.fechar();
  });

  beforeEach(async () => {
    mapas.limpar();
    await limparCache();
    registros = [
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(),
      jest.spyOn(Logger.prototype, 'error').mockImplementation(),
      jest.spyOn(Logger.prototype, 'log').mockImplementation(),
    ];
  });

  afterEach(() => jest.restoreAllMocks());

  it('achado preciso, aproximado e vazio', async () => {
    mapas.responder(BUSCA, { corpo: buscaPrecisa('full_match') });
    expect(await geocodificacao.localizar(ENDERECO)).toMatchObject({
      situacao: 'achado',
      preciso: true,
    });

    mapas.responder(BUSCA, { corpo: buscaPrecisa('match_by_street') });
    expect(
      await geocodificacao.localizar({ cidade: 'Outra', uf: 'SP' }),
    ).toMatchObject({
      situacao: 'achado',
      preciso: false,
    });

    mapas.responder(BUSCA, { corpo: buscaVazia });
    expect(
      await geocodificacao.localizar({ cidade: 'Vazia', uf: 'SP' }),
    ).toEqual({
      situacao: 'nao_encontrado',
    });
  });

  it('a URL simulada recebe a chave no parâmetro apiKey', async () => {
    mapas.responder(BUSCA, { corpo: buscaVazia });
    await geocodificacao.localizar(ENDERECO);
    const url = new URL(`http://x${mapas.recebidas[0]}`);
    expect(url.searchParams.get('apiKey')).toBe(CHAVE);
    expect(url.searchParams.get('filter')).toBe('countrycode:br');
  });

  it('geocodificação reversa converte e nunca é guardada', async () => {
    mapas.responder(REVERSA, { corpo: reversaCompleta });
    for (let i = 0; i < 2; i += 1)
      expect(await geocodificacao.enderecoDe(PRACA_SE)).toMatchObject({
        situacao: 'achado',
        endereco: { uf: 'SP', cep: '01001000' },
      });
    expect(mapas.recebidas).toHaveLength(2);
  });

  it('rota em metros, com a segunda chamada vinda do cache', async () => {
    mapas.responder(ROTA, { corpo: rotaDe(2100) });
    expect(await rota.distanciaMetros(PRACA_SE, PRACA_DA_LIBERDADE)).toBe(2100);
    expect(await rota.distanciaMetros(PRACA_SE, PRACA_DA_LIBERDADE)).toBe(2100);
    expect(mapas.recebidas).toHaveLength(1);
    expect(
      await redis.ttl('mapa:rota:-23.55052,-46.63331:-23.55845,-46.63502'),
    ).toBeGreaterThan(3500);
  });

  it('endereço achado fica no Redis só como hash, por até 24 h', async () => {
    mapas.responder(BUSCA, { corpo: buscaPrecisa() });
    await geocodificacao.localizar(ENDERECO);
    await geocodificacao.localizar(ENDERECO);
    expect(mapas.recebidas).toHaveLength(1);
    const [chave] = await redis.keys('mapa:local:*');
    expect(chave).toMatch(/^mapa:local:[0-9a-f]{64}$/);
    expect(await redis.ttl(chave)).toBeGreaterThan(86_000);
  });

  it.each([
    ['400 sem rota', 400],
    ['401 chave recusada', 401],
    ['429 limite', 429],
    ['500', 500],
  ])(
    '%s: indisponível, nada é guardado e o log não vaza dados',
    async (_nome, status) => {
      mapas.responder(BUSCA, { status, corpo: '{"statusCode":1}' });
      mapas.responder(ROTA, { status, corpo: '{"statusCode":1}' });
      expect(await geocodificacao.localizar(ENDERECO)).toEqual({
        situacao: 'indisponivel',
      });
      expect(
        await rota.distanciaMetros(PRACA_SE, PRACA_DA_LIBERDADE),
      ).toBeNull();
      expect(await redis.keys('mapa:*')).toEqual([]);
      const log = texto();
      expect(log).toContain(`status ${status}`);
      for (const proibido of [CHAVE, 'Fictícia', '23.55', '46.63', 'apiKey'])
        expect(log).not.toContain(proibido);
    },
  );

  it('tempo esgotado (3 s) e JSON quebrado são indisponíveis', async () => {
    mapas.responder(BUSCA, { corpo: buscaPrecisa(), esperaMs: 3300 });
    expect(await geocodificacao.localizar(ENDERECO)).toEqual({
      situacao: 'indisponivel',
    });
    mapas.responder(ROTA, { corpo: '{"results":[{"distance":' });
    expect(await rota.distanciaMetros(PRACA_SE, PRACA_DA_LIBERDADE)).toBeNull();
    expect(texto()).not.toContain(CHAVE);
  });
});

describe('composição sem chave', () => {
  it('sem URL ou chave as portas são as "indisponíveis"', async () => {
    const app = await subirAplicacao({
      geocodificacao: { url: 'https://api.exemplo.test', chave: null },
      rotas: { url: null, chave: CHAVE },
    });
    try {
      expect(
        await app
          .get<GeocodificacaoEndereco>(GEOCODIFICACAO_ENDERECO)
          .localizar({ cidade: 'X' }),
      ).toEqual({ situacao: 'indisponivel' });
      expect(
        await app
          .get<MedicaoRota>(MEDICAO_ROTA)
          .distanciaMetros(PRACA_SE, PRACA_DA_LIBERDADE),
      ).toBeNull();
    } finally {
      await app.close();
    }
  });
});
