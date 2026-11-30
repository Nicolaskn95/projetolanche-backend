import { problemasDeProducao } from '../../../../src/compartilhado/configuracao/regras-producao';

const seguro = {
  NODE_ENV: 'production' as const,
  COOKIE_SEGURO: true,
  URL_FRONTEND: 'https://exemplo.com.br',
  URL_API_PUBLICA: 'https://api.exemplo.com.br',
  ALERTA_EMAIL_DESTINO: 'alertas@exemplo.test' as string | null,
};

describe('problemasDeProducao (RNF08)', () => {
  it('produção toda em HTTPS com cookie seguro não tem problema', () => {
    expect(problemasDeProducao(seguro)).toEqual([]);
  });

  it('recusa COOKIE_SEGURO=false e diz qual variável', () => {
    const problemas = problemasDeProducao({ ...seguro, COOKIE_SEGURO: false });
    expect(problemas).toEqual([
      {
        variavel: 'COOKIE_SEGURO',
        mensagem: expect.stringContaining('true') as unknown,
      },
    ]);
  });

  it('recusa URL_FRONTEND em http', () => {
    const problemas = problemasDeProducao({
      ...seguro,
      URL_FRONTEND: 'http://exemplo.com.br',
    });
    expect(problemas.map((p) => p.variavel)).toEqual(['URL_FRONTEND']);
  });

  it('recusa URL_API_PUBLICA em http', () => {
    const problemas = problemasDeProducao({
      ...seguro,
      URL_API_PUBLICA: 'http://api.exemplo.com.br',
    });
    expect(problemas.map((p) => p.variavel)).toEqual(['URL_API_PUBLICA']);
  });

  it('aponta todas as variáveis erradas de uma vez', () => {
    const problemas = problemasDeProducao({
      NODE_ENV: 'production',
      COOKIE_SEGURO: false,
      URL_FRONTEND: 'http://a',
      URL_API_PUBLICA: 'http://b',
      ALERTA_EMAIL_DESTINO: null,
    });
    expect(problemas.map((p) => p.variavel)).toEqual([
      'COOKIE_SEGURO',
      'URL_FRONTEND',
      'URL_API_PUBLICA',
      'ALERTA_EMAIL_DESTINO',
    ]);
  });

  it('recusa ALERTA_EMAIL_DESTINO vazio (RNF13)', () => {
    const problemas = problemasDeProducao({
      ...seguro,
      ALERTA_EMAIL_DESTINO: null,
    });
    expect(problemas.map((p) => p.variavel)).toEqual(['ALERTA_EMAIL_DESTINO']);
  });

  it.each(['development', 'test'] as const)('em %s nada muda', (NODE_ENV) => {
    expect(
      problemasDeProducao({
        NODE_ENV,
        COOKIE_SEGURO: false,
        URL_FRONTEND: 'http://localhost:3000',
        URL_API_PUBLICA: 'http://localhost:3001',
        ALERTA_EMAIL_DESTINO: null,
      }),
    ).toEqual([]);
  });
});
