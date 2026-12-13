import { Logger } from '@nestjs/common';

import type { BuscaHttp } from '../../../../../../src/modulos/entregas/infraestrutura/saida/chamada-geoapify';
import { GeocodificacaoGeoapify } from '../../../../../../src/modulos/entregas/infraestrutura/saida/geocodificacao.geoapify';
import { MedicaoRotaGeoapify } from '../../../../../../src/modulos/entregas/infraestrutura/saida/medicao-rota.geoapify';
import {
  buscaPrecisa,
  buscaVazia,
  PRACA_DA_LIBERDADE,
  PRACA_SE,
  reversaCompleta,
  rotaDe,
} from '../../../../../apoio/respostas-geoapify';

const CONFIG = { url: 'https://mapas.exemplo.test', chave: 'CHAVE-FALSA-123' };

function busca(
  status: number,
  texto: string,
): { busca: BuscaHttp; urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    busca: (url) => {
      urls.push(url);
      return Promise.resolve({ status, texto });
    },
  };
}

describe('GeocodificacaoGeoapify', () => {
  let avisos: jest.SpyInstance;
  beforeEach(() => {
    avisos = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('monta a busca estruturada só com os campos presentes', async () => {
    const { busca: b, urls } = busca(200, buscaPrecisa());
    const resultado = await new GeocodificacaoGeoapify(CONFIG, b).localizar({
      numero: '100',
      logradouro: 'Praça da Sé',
      cep: '01001000',
      cidade: 'São Paulo',
      uf: 'SP',
    });

    expect(resultado).toMatchObject({ situacao: 'achado', preciso: true });
    const url = new URL(urls[0]);
    expect(url.origin + url.pathname).toBe(
      'https://mapas.exemplo.test/v1/geocode/search',
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      housenumber: '100',
      street: 'Praça da Sé',
      postcode: '01001-000',
      city: 'São Paulo',
      state: 'São Paulo',
      country: 'Brasil',
      filter: 'countrycode:br',
      lang: 'pt',
      limit: '1',
      format: 'json',
      apiKey: 'CHAVE-FALSA-123',
    });
  });

  it('tentativa só com cidade e UF não manda os outros campos', async () => {
    const { busca: b, urls } = busca(200, buscaVazia);
    const resultado = await new GeocodificacaoGeoapify(CONFIG, b).localizar({
      cidade: 'Santos',
      uf: null,
    });
    expect(resultado).toEqual({ situacao: 'nao_encontrado' });
    const campos = new URL(urls[0]).searchParams;
    expect(campos.get('city')).toBe('Santos');
    for (const nome of ['housenumber', 'street', 'postcode', 'state'])
      expect(campos.has(nome)).toBe(false);
  });

  it('sem nenhum campo de endereço não chama o provedor', async () => {
    const { busca: b, urls } = busca(200, buscaPrecisa());
    const resultado = await new GeocodificacaoGeoapify(CONFIG, b).localizar({
      bairro: 'Sé',
    });
    expect(resultado).toEqual({ situacao: 'nao_encontrado' });
    expect(urls).toEqual([]);
  });

  it('CEP que já traz outro formato segue como veio', async () => {
    const { busca: b, urls } = busca(200, buscaVazia);
    await new GeocodificacaoGeoapify(CONFIG, b).localizar({ cep: '01001-000' });
    expect(new URL(urls[0]).searchParams.get('postcode')).toBe('01001-000');
  });

  it('status 200 e 299 são sucesso', async () => {
    for (const status of [200, 299]) {
      const { busca: b } = busca(status, buscaPrecisa());
      expect(
        await new GeocodificacaoGeoapify(CONFIG, b).localizar({ cidade: 'X' }),
      ).toMatchObject({ situacao: 'achado' });
    }
  });

  it('a reversa manda lat, lon e idioma, e converte', async () => {
    const { busca: b, urls } = busca(200, reversaCompleta);
    const resultado = await new GeocodificacaoGeoapify(CONFIG, b).enderecoDe(
      PRACA_SE,
    );
    expect(resultado).toMatchObject({
      situacao: 'achado',
      endereco: { cidade: 'São Paulo', uf: 'SP' },
    });
    const url = new URL(urls[0]);
    expect(url.pathname).toBe('/v1/geocode/reverse');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      lat: '-23.55052',
      lon: '-46.63331',
      lang: 'pt',
      format: 'json',
      apiKey: 'CHAVE-FALSA-123',
    });
  });

  it.each([400, 401, 403, 429, 500, 503, 199, 300])(
    'status %i é indisponível, com log só do status',
    async (status) => {
      const { busca: b } = busca(status, buscaPrecisa());
      const geo = new GeocodificacaoGeoapify(CONFIG, b);
      expect(await geo.localizar({ cidade: 'Santos' })).toEqual({
        situacao: 'indisponivel',
      });
      expect(await geo.enderecoDe(PRACA_SE)).toEqual({
        situacao: 'indisponivel',
      });
      expect(avisos).toHaveBeenCalledWith(
        `Geocodificação indisponível (status ${status}).`,
      );
    },
  );

  it('falha de rede e tempo esgotado são indisponíveis, sem o erro no log', async () => {
    const falha: BuscaHttp = () =>
      Promise.reject(new Error(`falhou ${CONFIG.chave} ${CONFIG.url}`));
    const geo = new GeocodificacaoGeoapify(CONFIG, falha);
    expect(await geo.localizar({ cidade: 'Santos' })).toEqual({
      situacao: 'indisponivel',
    });
    expect(avisos).toHaveBeenCalledWith(
      'Geocodificação indisponível (sem resposta).',
    );
    expect(JSON.stringify(avisos.mock.calls)).not.toContain(CONFIG.chave);
  });

  it('corpo ilegível com status 200 é indisponível', async () => {
    const { busca: b } = busca(200, 'não é json');
    expect(
      await new GeocodificacaoGeoapify(CONFIG, b).localizar({ cidade: 'X' }),
    ).toEqual({ situacao: 'indisponivel' });
  });
});

describe('MedicaoRotaGeoapify', () => {
  let avisos: jest.SpyInstance;
  beforeEach(() => {
    avisos = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('pede a rota de carro, origem primeiro, e devolve os metros', async () => {
    const { busca: b, urls } = busca(200, rotaDe(1800));
    const metros = await new MedicaoRotaGeoapify(CONFIG, b).distanciaMetros(
      PRACA_SE,
      PRACA_DA_LIBERDADE,
    );
    expect(metros).toBe(1800);
    const url = new URL(urls[0]);
    expect(url.pathname).toBe('/v1/routing');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      waypoints: '-23.55052,-46.63331|-23.55845,-46.63502',
      mode: 'drive',
      type: 'short',
      units: 'metric',
      format: 'json',
      apiKey: 'CHAVE-FALSA-123',
    });
  });

  it.each([400, 401, 429, 500])(
    'status %i é null, com log só do status',
    async (status) => {
      const { busca: b } = busca(status, rotaDe(5));
      expect(
        await new MedicaoRotaGeoapify(CONFIG, b).distanciaMetros(
          PRACA_SE,
          PRACA_DA_LIBERDADE,
        ),
      ).toBeNull();
      expect(avisos).toHaveBeenCalledWith(
        `Rota indisponível (status ${status}).`,
      );
    },
  );

  it('rede fora do ar e lista vazia são null', async () => {
    const falha: BuscaHttp = () => Promise.reject(new Error('x'));
    expect(
      await new MedicaoRotaGeoapify(CONFIG, falha).distanciaMetros(
        PRACA_SE,
        PRACA_DA_LIBERDADE,
      ),
    ).toBeNull();
    const { busca: vazia } = busca(200, '{"results":[]}');
    expect(
      await new MedicaoRotaGeoapify(CONFIG, vazia).distanciaMetros(
        PRACA_SE,
        PRACA_DA_LIBERDADE,
      ),
    ).toBeNull();
  });
});
