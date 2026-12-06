import { Logger } from '@nestjs/common';

import { TEMPO_LIMITE_CURTO_MS } from '../../../../../../src/compartilhado/tempo/com-tempo-limite';
import {
  ConsultaCepEncadeada,
  type CacheTexto,
  type FonteCep,
} from '../../../../../../src/modulos/entregas/infraestrutura/saida/consulta-cep.encadeada';
import { converterRespostaBrasilApi } from '../../../../../../src/modulos/entregas/infraestrutura/saida/resposta-brasilapi';
import { converterRespostaOpenCep } from '../../../../../../src/modulos/entregas/infraestrutura/saida/resposta-opencep';
import {
  converterRespostaViaCep,
  type RespostaHttp,
} from '../../../../../../src/modulos/entregas/infraestrutura/saida/resposta-viacep';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const CEP = '11010000';
const CHAVE = `cep:${CEP}`;
const TRINTA_DIAS_SEGUNDOS = 30 * 24 * 60 * 60;

const CORPO_VIACEP = JSON.stringify({
  logradouro: 'Rua XV de Novembro',
  bairro: 'Centro',
  localidade: 'Santos',
  uf: 'SP',
});
const CORPO_BRASILAPI = JSON.stringify({
  street: 'Rua XV de Novembro',
  neighborhood: 'Centro',
  city: 'Santos',
  state: 'SP',
});
const CORPO_OPENCEP = CORPO_VIACEP;
const ENDERECO_CENTRO = {
  cep: CEP,
  logradouro: 'Rua XV de Novembro',
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
};

const COM_BAIRRO = { situacao: 'com_bairro', endereco: ENDERECO_CENTRO };
const INDISPONIVEL = { situacao: 'indisponivel' };
const NAO_ENCONTRADO = { situacao: 'nao_encontrado' };

const nunca = <T>() => new Promise<T>(() => undefined);
const depois = <T>(ms: number, valor: T) =>
  new Promise<T>((resolver) => setTimeout(() => resolver(valor), ms));
const fora = () => Promise.resolve({ status: 500, texto: 'falhou' });

class FonteFalsa implements FonteCep {
  readonly buscados: string[] = [];
  constructor(public responder: () => Promise<RespostaHttp>) {}

  buscar(cep: string): Promise<RespostaHttp> {
    this.buscados.push(cep);
    return this.responder();
  }
}

class CacheFalso implements CacheTexto {
  readonly guardados = new Map<string, { texto: string; validade: number }>();
  ler: (chave: string) => Promise<string | null> = (chave) =>
    Promise.resolve(this.guardados.get(chave)?.texto ?? null);
  gravar: (chave: string, texto: string, validade: number) => Promise<void> = (
    chave,
    texto,
    validade,
  ) => {
    this.guardados.set(chave, { texto, validade });
    return Promise.resolve();
  };
}

let cache: CacheFalso;

function guardadoComoObjeto(): unknown {
  return JSON.parse(cache.guardados.get(CHAVE)?.texto ?? 'null');
}

describe('ConsultaCepEncadeada (ViaCEP, BrasilAPI e OpenCEP com cache, RNF16; seção 11.9)', () => {
  let viacep: FonteFalsa;
  let brasilapi: FonteFalsa;
  let opencep: FonteFalsa;
  let consulta: ConsultaCepEncadeada;
  let registro: RegistroFalso;

  beforeEach(() => {
    viacep = new FonteFalsa(() =>
      Promise.resolve({ status: 200, texto: CORPO_VIACEP }),
    );
    brasilapi = new FonteFalsa(() =>
      Promise.resolve({ status: 200, texto: CORPO_BRASILAPI }),
    );
    opencep = new FonteFalsa(() =>
      Promise.resolve({ status: 200, texto: CORPO_OPENCEP }),
    );
    cache = new CacheFalso();
    consulta = new ConsultaCepEncadeada(
      [
        { fonte: viacep, converter: converterRespostaViaCep },
        { fonte: brasilapi, converter: converterRespostaBrasilApi },
        { fonte: opencep, converter: converterRespostaOpenCep },
      ],
      cache,
    );
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
  });

  afterEach(() => {
    Logger.overrideLogger(false);
    jest.useRealTimers();
  });

  it('ViaCEP responde: os outros não são chamados, e o resultado convertido vai para cep:<cep> por 30 dias', async () => {
    expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);

    expect(viacep.buscados).toEqual([CEP]);
    expect(brasilapi.buscados).toEqual([]);
    expect(opencep.buscados).toEqual([]);
    expect(guardadoComoObjeto()).toEqual(COM_BAIRRO);
    expect(cache.guardados.get(CHAVE)).toEqual({
      texto: expect.any(String) as unknown,
      validade: TRINTA_DIAS_SEGUNDOS,
    });
  });

  it('ViaCEP fora: a BrasilAPI responde, e o cache guarda o convertido, não a resposta crua', async () => {
    viacep.responder = fora;

    expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);

    expect(opencep.buscados).toEqual([]);
    expect(guardadoComoObjeto()).toEqual(COM_BAIRRO);
  });

  it('ViaCEP e BrasilAPI fora: a OpenCEP responde', async () => {
    viacep.responder = fora;
    brasilapi.responder = () => Promise.resolve({ status: 429, texto: '' });

    expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);
    expect(opencep.buscados).toEqual([CEP]);
  });

  it.each([
    ['falha de rede', () => Promise.reject(new Error('ECONNREFUSED'))],
    [
      'corpo fora do formato',
      () => Promise.resolve({ status: 200, texto: '{' }),
    ],
  ])('ViaCEP com %s: passa para a BrasilAPI', async (_caso, responder) => {
    viacep.responder = responder;

    expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);
    expect(brasilapi.buscados).toEqual([CEP]);
  });

  it('ViaCEP não encontrado: resposta final, nenhum outro é chamado, e o cache guarda', async () => {
    viacep.responder = () =>
      Promise.resolve({ status: 200, texto: '{"erro": "true"}' });

    expect(await consulta.consultar(CEP)).toEqual(NAO_ENCONTRADO);
    expect(await consulta.consultar(CEP)).toEqual(NAO_ENCONTRADO);

    expect(viacep.buscados).toEqual([CEP]);
    expect(brasilapi.buscados).toEqual([]);
    expect(opencep.buscados).toEqual([]);
  });

  it('BrasilAPI 404 (service_error) depois do ViaCEP fora: segue para a OpenCEP', async () => {
    viacep.responder = fora;
    brasilapi.responder = () => Promise.resolve({ status: 404, texto: '{}' });

    expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);
    expect(opencep.buscados).toEqual([CEP]);
  });

  it('BrasilAPI 404 e OpenCEP 404: não encontrado, resposta final da OpenCEP', async () => {
    viacep.responder = fora;
    brasilapi.responder = () => Promise.resolve({ status: 404, texto: '{}' });
    opencep.responder = () =>
      Promise.resolve({ status: 404, texto: '{"error":true}' });

    expect(await consulta.consultar(CEP)).toEqual(NAO_ENCONTRADO);
  });

  it('os três fora: indisponível, sem guardar', async () => {
    viacep.responder = fora;
    brasilapi.responder = fora;
    opencep.responder = fora;

    expect(await consulta.consultar(CEP)).toEqual(INDISPONIVEL);
    expect(cache.guardados.size).toBe(0);
  });

  it('com cache: responde sem chegar a nenhum serviço', async () => {
    await consulta.consultar(CEP);

    expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);
    expect(viacep.buscados).toEqual([CEP]);
  });

  it('cache com texto estragado ou no formato antigo: consulta os serviços de novo', async () => {
    cache.guardados.set(CHAVE, { texto: CORPO_VIACEP, validade: 1 });

    expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);
    expect(viacep.buscados).toEqual([CEP]);
  });

  it('resultado sem_bairro também é guardado e servido', async () => {
    viacep.responder = () =>
      Promise.resolve({
        status: 200,
        texto: JSON.stringify({
          logradouro: '',
          bairro: '',
          localidade: 'Santos',
          uf: 'SP',
        }),
      });
    const esperado = {
      situacao: 'sem_bairro',
      endereco: { cep: CEP, logradouro: null, cidade: 'Santos', uf: 'SP' },
    };

    expect(await consulta.consultar(CEP)).toEqual(esperado);
    expect(await consulta.consultar(CEP)).toEqual(esperado);
    expect(viacep.buscados).toHaveLength(1);
  });

  it('serviço que não responde em 2 s: passa ao seguinte, sem guardar o atraso', async () => {
    jest.useFakeTimers();
    viacep.responder = nunca;

    const resultado = consulta.consultar(CEP);
    await jest.advanceTimersByTimeAsync(2000);

    expect(await resultado).toEqual(COM_BAIRRO);
    expect(brasilapi.buscados).toEqual([CEP]);
  });

  it('serviço que responde antes dos 2 s: vale a resposta, sem chamar o seguinte', async () => {
    jest.useFakeTimers();
    viacep.responder = () => depois(1999, { status: 200, texto: CORPO_VIACEP });

    const resultado = consulta.consultar(CEP);
    await jest.advanceTimersByTimeAsync(1999);

    expect(await resultado).toEqual(COM_BAIRRO);
    expect(brasilapi.buscados).toEqual([]);
  });

  describe('Redis indisponível: segue sem cache (falha aberta) e registra o erro', () => {
    it('leitura que falha: consulta os serviços', async () => {
      cache.ler = () => Promise.reject(new Error('Redis fora do ar'));

      expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);
      expect(registro.erros).toEqual([
        expect.stringContaining('Cache de CEP indisponível'),
      ]);
    });

    it('leitura que não responde no tempo curto: consulta os serviços', async () => {
      jest.useFakeTimers();
      cache.ler = nunca;

      const resultado = consulta.consultar(CEP);
      await jest.advanceTimersByTimeAsync(TEMPO_LIMITE_CURTO_MS);

      expect(await resultado).toEqual(COM_BAIRRO);
    });

    it('gravação que falha: devolve o endereço mesmo assim', async () => {
      cache.gravar = () => Promise.reject(new Error('Redis fora do ar'));

      expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);
      expect(registro.erros).toHaveLength(1);
    });

    it('gravação que não responde no tempo curto: devolve o endereço', async () => {
      jest.useFakeTimers();
      cache.gravar = nunca;

      const resultado = consulta.consultar(CEP);
      await jest.advanceTimersByTimeAsync(TEMPO_LIMITE_CURTO_MS);

      expect(await resultado).toEqual(COM_BAIRRO);
    });
  });
});
