import {
  criarRegistroErros,
  limparEvento,
  opcoesSentry,
  RegistroErrosSentry,
} from '../../../../src/compartilhado/observabilidade/registro-erros.sentry';
import { GlitchTipSimulado } from '../../../apoio/glitchtip-simulado';

describe('opcoesSentry', () => {
  const opcoes = opcoesSentry({
    dsn: 'http://k@127.0.0.1:1/1',
    ambiente: 'production',
    release: '1.2.3',
  });

  it('sem PII, sem integração automática, com ambiente e versão (seção 11.43)', () => {
    expect(opcoes).toMatchObject({
      dsn: 'http://k@127.0.0.1:1/1',
      environment: 'production',
      release: '1.2.3',
      sendDefaultPii: false,
      integrations: [],
      enableRuntimeChannelInjection: false,
    });
  });

  it('beforeSend apaga request, user e breadcrumbs e mantém o resto', () => {
    const evento = {
      request: { url: 'x', cookies: 'a=b', headers: { h: '1' } },
      user: { ip_address: '1.2.3.4' },
      breadcrumbs: [{ message: 'x' }],
      tags: { tenantId: 'a' },
    };
    expect(limparEvento(evento)).toEqual({ tags: { tenantId: 'a' } });
  });
});

describe('RegistroErrosSentry com o GlitchTip simulado', () => {
  const servidor = new GlitchTipSimulado();
  const novo = (limiteEnvioMs = 300) =>
    new RegistroErrosSentry(
      opcoesSentry({
        dsn: servidor.dsn,
        ambiente: 'test',
        release: '9.9.9',
        limiteEnvioMs,
      }),
    );

  beforeAll(() => servidor.iniciar());
  afterAll(() => servidor.parar());
  afterEach(() => {
    servidor.mudo = false;
    servidor.eventos.length = 0;
  });

  it('manda o evento com a pilha, as etiquetas, o ambiente e a versão, sem dado da requisição', async () => {
    const registro = novo();
    registro.registrar({
      mensagem: 'Falha ao estornar.',
      erro: {
        nome: 'TypeError',
        mensagem: 'quebrou',
        pilha: 'TypeError: quebrou\n    at f (/app/x.js:1:2)',
      },
      etiquetas: { tenantId: 'loja-1', numeroPedido: '7' },
    });
    await registro.descarregar(2000);
    await servidor.esperarEventos(1);

    expect(servidor.eventos).toHaveLength(1);
    const [evento] = servidor.eventos;
    expect(evento?.exception?.values[0]).toMatchObject({
      type: 'TypeError',
      value: 'quebrou',
    });
    expect(evento?.tags).toEqual({ tenantId: 'loja-1', numeroPedido: '7' });
    expect(evento).toMatchObject({ environment: 'test', release: '9.9.9' });
    expect(evento?.extra).toEqual({ mensagem: 'Falha ao estornar.' });
    for (const campo of ['request', 'user', 'breadcrumbs']) {
      expect(evento).not.toHaveProperty(campo);
    }
  });

  it('erro do Mongo (só nome e código) vai sem mensagem do driver', async () => {
    const registro = novo();
    registro.registrar({
      mensagem: 'Falha.',
      erro: { nome: 'MongoServerError', codigo: 11000 },
      etiquetas: {},
    });
    await registro.descarregar(2000);
    await servidor.esperarEventos(1);

    expect(servidor.eventos[0]?.exception?.values[0]).toMatchObject({
      type: 'MongoServerError',
      value: 'Erro MongoServerError (sem mensagem, RNF09)',
    });
  });

  it('serviço sem resposta: registrar volta na hora e descarregar respeita o limite', async () => {
    servidor.mudo = true;
    const registro = novo(200);
    const inicio = Date.now();

    registro.registrar({
      mensagem: 'x',
      erro: { nome: 'Error', mensagem: 'y', pilha: '' },
      etiquetas: {},
    });
    const aposRegistrar = Date.now() - inicio;
    await registro.descarregar(500);

    expect(aposRegistrar).toBeLessThan(100);
    expect(Date.now() - inicio).toBeLessThan(1500);
  });
});

describe('criarRegistroErros', () => {
  it('DSN vazia: nenhum serviço e nenhuma chamada de rede', () => {
    const fetchEspiao = jest.spyOn(globalThis, 'fetch');
    expect(
      criarRegistroErros({ dsn: null, ambiente: 'test', release: undefined }),
    ).toBeNull();
    expect(fetchEspiao).not.toHaveBeenCalled();
    fetchEspiao.mockRestore();
  });

  it('com DSN, cria o adaptador', () => {
    expect(
      criarRegistroErros({
        dsn: 'http://k@127.0.0.1:1/1',
        ambiente: 'test',
        release: undefined,
      }),
    ).toBeInstanceOf(RegistroErrosSentry);
  });
});
