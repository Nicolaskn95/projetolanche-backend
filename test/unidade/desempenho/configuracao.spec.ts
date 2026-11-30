import { lerConfiguracaoCarga } from '../../desempenho/configuracao';

const base = {
  URL_AMBIENTE_MEDICAO: 'https://api-medicao.exemplo.test',
  TELEFONES_TESTE_CARGA: '1130000001, 1130000002',
  DOMINIOS_PRODUCAO: 'exemplo.com.br,www.exemplo.com.br',
};

describe('lerConfiguracaoCarga', () => {
  it('le o endereco sem barra final e a lista de telefones sem espacos', () => {
    const r = lerConfiguracaoCarga(base);
    expect(r).toEqual({
      ok: true,
      configuracao: {
        urlApi: 'https://api-medicao.exemplo.test',
        telefones: ['1130000001', '1130000002'],
        urlRedis: null,
        pedidosPorMinuto: 50,
        minutos: 10,
        quantidadeLojas: 3,
      },
    });
  });

  it('recusa sem URL_AMBIENTE_MEDICAO', () => {
    const r = lerConfiguracaoCarga({
      ...base,
      URL_AMBIENTE_MEDICAO: undefined,
    });
    expect(r).toEqual({
      ok: false,
      motivo: 'Defina URL_AMBIENTE_MEDICAO (endereco da API medida).',
    });
  });

  it('recusa sem TELEFONES_TESTE_CARGA ou com a lista vazia', () => {
    const motivo =
      'Defina TELEFONES_TESTE_CARGA com os numeros fornecidos pelo dono, separados por virgula.';
    expect(
      lerConfiguracaoCarga({ ...base, TELEFONES_TESTE_CARGA: undefined }),
    ).toEqual({ ok: false, motivo });
    expect(
      lerConfiguracaoCarga({ ...base, TELEFONES_TESTE_CARGA: ' , ' }),
    ).toEqual({ ok: false, motivo });
  });

  it('recusa telefone fora do formato (so digitos, DDD + numero)', () => {
    const r = lerConfiguracaoCarga({
      ...base,
      TELEFONES_TESTE_CARGA: '1130000001,abc',
    });
    expect(r).toEqual({
      ok: false,
      motivo:
        'Telefone invalido em TELEFONES_TESTE_CARGA (so digitos, DDD e numero).',
    });
  });

  it('recusa sem a lista DOMINIOS_PRODUCAO, para nunca adivinhar o que e producao', () => {
    const r = lerConfiguracaoCarga({ ...base, DOMINIOS_PRODUCAO: ' ' });
    expect(r).toEqual({
      ok: false,
      motivo:
        'Defina DOMINIOS_PRODUCAO (dominios de producao, separados por virgula).',
    });
  });

  it.each([
    'https://exemplo.com.br',
    'https://api.exemplo.com.br',
    'https://API.Exemplo.com.br:8443/x',
  ])('recusa o dominio de producao %s e seus subdominios', (url) => {
    const r = lerConfiguracaoCarga({ ...base, URL_AMBIENTE_MEDICAO: url });
    expect(r).toEqual({
      ok: false,
      motivo:
        'URL_AMBIENTE_MEDICAO aponta para o dominio de producao; a medicao so roda no ambiente de medicao.',
    });
  });

  it('nao confunde um dominio que apenas termina com o texto de producao', () => {
    const r = lerConfiguracaoCarga({
      ...base,
      URL_AMBIENTE_MEDICAO: 'https://meuexemplo.com.br',
    });
    expect(r.ok).toBe(true);
  });

  it('recusa endereco que nao e URL', () => {
    const r = lerConfiguracaoCarga({
      ...base,
      URL_AMBIENTE_MEDICAO: 'api-medicao',
    });
    expect(r).toEqual({
      ok: false,
      motivo: 'URL_AMBIENTE_MEDICAO nao e um endereco valido.',
    });
  });

  it('aceita o Redis opcional', () => {
    const r = lerConfiguracaoCarga({
      ...base,
      REDIS_URL_MEDICAO: 'redis://x:1',
    });
    expect(r).toMatchObject({
      ok: true,
      configuracao: { urlRedis: 'redis://x:1' },
    });
  });

  it('aceita ritmo, duracao e lojas pelo ambiente e recusa valor invalido', () => {
    const r = lerConfiguracaoCarga({
      ...base,
      CARGA_PEDIDOS_POR_MINUTO: '120',
      CARGA_MINUTOS: '0.5',
      CARGA_LOJAS: '2',
    });
    expect(r).toMatchObject({
      ok: true,
      configuracao: { pedidosPorMinuto: 120, minutos: 0.5, quantidadeLojas: 2 },
    });
    for (const chave of [
      'CARGA_PEDIDOS_POR_MINUTO',
      'CARGA_MINUTOS',
      'CARGA_LOJAS',
    ]) {
      expect(lerConfiguracaoCarga({ ...base, [chave]: '0' }).ok).toBe(false);
      expect(lerConfiguracaoCarga({ ...base, [chave]: 'x' }).ok).toBe(false);
    }
  });
});
