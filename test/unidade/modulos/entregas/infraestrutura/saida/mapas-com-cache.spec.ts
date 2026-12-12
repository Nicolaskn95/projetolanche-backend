import { Logger } from '@nestjs/common';

import type {
  GeocodificacaoEndereco,
  ResultadoEnderecoDe,
  ResultadoLocalizacao,
} from '../../../../../../src/modulos/entregas/aplicacao/portas/geocodificacao-endereco.porta';
import type { MedicaoRota } from '../../../../../../src/modulos/entregas/aplicacao/portas/medicao-rota.porta';
import {
  chaveDoEndereco,
  GeocodificacaoComCache,
} from '../../../../../../src/modulos/entregas/infraestrutura/saida/geocodificacao.cache';
import { MedicaoRotaComCache } from '../../../../../../src/modulos/entregas/infraestrutura/saida/medicao-rota.cache';
import { CacheTextoMemoria } from '../../../../../apoio/cache-texto.memoria';

const A = { latitude: -23.550521, longitude: -46.633309 };
const B = { latitude: -23.558451, longitude: -46.635021 };

class GeocodificacaoFalsa implements GeocodificacaoEndereco {
  chamadas = 0;
  reversas = 0;
  constructor(public resultado: ResultadoLocalizacao) {}
  localizar(): Promise<ResultadoLocalizacao> {
    this.chamadas += 1;
    return Promise.resolve(this.resultado);
  }
  enderecoDe(): Promise<ResultadoEnderecoDe> {
    this.reversas += 1;
    return Promise.resolve({ situacao: 'nao_encontrado' });
  }
}

class RotaFalsa implements MedicaoRota {
  chamadas = 0;
  constructor(public resultado: number | null) {}
  distanciaMetros(): Promise<number | null> {
    this.chamadas += 1;
    return Promise.resolve(this.resultado);
  }
}

const ACHADO: ResultadoLocalizacao = {
  situacao: 'achado',
  coordenadas: A,
  preciso: true,
};

describe('cache da geocodificação (S6-16)', () => {
  let cache: CacheTextoMemoria;
  let erros: jest.SpyInstance;
  beforeEach(() => {
    cache = new CacheTextoMemoria();
    erros = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('guarda o achado por 24 h e o devolve sem chamar o provedor', async () => {
    const interna = new GeocodificacaoFalsa(ACHADO);
    const geo = new GeocodificacaoComCache(interna, cache);
    const endereco = { cidade: 'Santos', uf: 'SP' };

    expect(await geo.localizar(endereco)).toEqual(ACHADO);
    expect(await geo.localizar(endereco)).toEqual(ACHADO);

    expect(interna.chamadas).toBe(1);
    const [guardado] = [...cache.itens.values()];
    expect(guardado?.validade).toBe(86_400);
  });

  it('guarda também o não encontrado', async () => {
    const interna = new GeocodificacaoFalsa({ situacao: 'nao_encontrado' });
    const geo = new GeocodificacaoComCache(interna, cache);
    await geo.localizar({ cidade: 'Nada' });
    expect(await geo.localizar({ cidade: 'Nada' })).toEqual({
      situacao: 'nao_encontrado',
    });
    expect(interna.chamadas).toBe(1);
  });

  it('nunca guarda indisponível', async () => {
    const interna = new GeocodificacaoFalsa({ situacao: 'indisponivel' });
    const geo = new GeocodificacaoComCache(interna, cache);
    await geo.localizar({ cidade: 'Santos' });
    await geo.localizar({ cidade: 'Santos' });
    expect(interna.chamadas).toBe(2);
    expect(cache.itens.size).toBe(0);
  });

  it('ignora texto estragado no cache e consulta o provedor', async () => {
    const interna = new GeocodificacaoFalsa(ACHADO);
    const geo = new GeocodificacaoComCache(interna, cache);
    cache.itens.set(chaveDoEndereco({ cidade: 'Santos' }), {
      texto: '{"situacao":"achado"}',
      validade: 1,
    });
    expect(await geo.localizar({ cidade: 'Santos' })).toEqual(ACHADO);
    expect(interna.chamadas).toBe(1);
  });

  it('o ponto do aparelho para endereço nunca é guardado', async () => {
    const interna = new GeocodificacaoFalsa(ACHADO);
    const geo = new GeocodificacaoComCache(interna, cache);
    await geo.enderecoDe(A);
    await geo.enderecoDe(A);
    expect(interna.reversas).toBe(2);
    expect(cache.itens.size).toBe(0);
  });

  it('Redis fora do ar: segue sem cache e registra erro sem dados', async () => {
    cache.fora = true;
    const interna = new GeocodificacaoFalsa(ACHADO);
    const geo = new GeocodificacaoComCache(interna, cache);
    expect(await geo.localizar({ cidade: 'Santos' })).toEqual(ACHADO);
    expect(erros).toHaveBeenCalledWith(
      'Cache de mapas indisponível; a consulta segue sem ele.',
    );
  });

  it('a chave é um hash sem acento nem caixa, e muda com cada campo', () => {
    const a = chaveDoEndereco({ cidade: 'SÃO Paulo', uf: 'SP' });
    expect(a).toMatch(/^mapa:local:[0-9a-f]{64}$/);
    expect(chaveDoEndereco({ cidade: 'sao paulo', uf: 'SP' })).toBe(a);
    const todos = [
      { cep: '1' },
      { logradouro: '1' },
      { numero: '1' },
      { bairro: '1' },
      { cidade: '1' },
      { uf: '1' },
    ].map(chaveDoEndereco);
    expect(new Set(todos).size).toBe(6);
  });
});

describe('cache da medição de rota (S6-16)', () => {
  let cache: CacheTextoMemoria;
  let erros: jest.SpyInstance;
  beforeEach(() => {
    cache = new CacheTextoMemoria();
    erros = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('guarda a distância por 1 h, com a chave de 5 casas', async () => {
    const interna = new RotaFalsa(1500);
    const rota = new MedicaoRotaComCache(interna, cache);

    expect(await rota.distanciaMetros(A, B)).toBe(1500);
    expect(await rota.distanciaMetros(A, B)).toBe(1500);

    expect(interna.chamadas).toBe(1);
    expect([...cache.itens.entries()]).toEqual([
      [
        'mapa:rota:-23.55052,-46.63331:-23.55845,-46.63502',
        { texto: '1500', validade: 3600 },
      ],
    ]);
  });

  it('pontos que diferem só além da quinta casa dividem a entrada', async () => {
    const interna = new RotaFalsa(10);
    const rota = new MedicaoRotaComCache(interna, cache);
    await rota.distanciaMetros(A, B);
    await rota.distanciaMetros({ ...A, latitude: A.latitude + 0.000001 }, B);
    expect(interna.chamadas).toBe(1);
  });

  it('distância zero guardada vale como acerto', async () => {
    const interna = new RotaFalsa(0);
    const rota = new MedicaoRotaComCache(interna, cache);
    await rota.distanciaMetros(A, B);
    expect(await rota.distanciaMetros(A, B)).toBe(0);
    expect(interna.chamadas).toBe(1);
  });

  it('null (indisponível) nunca é guardado', async () => {
    const interna = new RotaFalsa(null);
    const rota = new MedicaoRotaComCache(interna, cache);
    expect(await rota.distanciaMetros(A, B)).toBeNull();
    await rota.distanciaMetros(A, B);
    expect(interna.chamadas).toBe(2);
    expect(cache.itens.size).toBe(0);
  });

  it('valor estragado no cache é ignorado', async () => {
    const interna = new RotaFalsa(42);
    const rota = new MedicaoRotaComCache(interna, cache);
    await rota.distanciaMetros(A, B);
    for (const chave of cache.itens.keys())
      cache.itens.set(chave, { texto: '-5', validade: 1 });
    expect(await rota.distanciaMetros(A, B)).toBe(42);
    expect(interna.chamadas).toBe(2);
  });

  it('Redis fora do ar: segue sem cache e registra erro', async () => {
    cache.fora = true;
    const rota = new MedicaoRotaComCache(new RotaFalsa(7), cache);
    expect(await rota.distanciaMetros(A, B)).toBe(7);
    expect(erros).toHaveBeenCalledWith(
      'Cache de mapas indisponível; a consulta segue sem ele.',
    );
  });
});
