import { Logger } from '@nestjs/common';

import { TEMPO_LIMITE_CURTO_MS } from '../../../../../../src/compartilhado/tempo/com-tempo-limite';
import {
  ConsultaCepViaCep,
  type CacheTexto,
  type FonteViaCep,
} from '../../../../../../src/modulos/entregas/infraestrutura/saida/consulta-cep.viacep';
import type { RespostaHttp } from '../../../../../../src/modulos/entregas/infraestrutura/saida/resposta-viacep';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const CEP = '11010000';
const CHAVE = `viacep:${CEP}`;
const TRINTA_DIAS_SEGUNDOS = 30 * 24 * 60 * 60;

const CORPO_CENTRO = JSON.stringify({
  logradouro: 'Rua XV de Novembro',
  bairro: 'Centro',
  localidade: 'Santos',
  uf: 'SP',
});
const ENDERECO_CENTRO = {
  cep: CEP,
  logradouro: 'Rua XV de Novembro',
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
};

const COM_BAIRRO = { situacao: 'com_bairro', endereco: ENDERECO_CENTRO };
const INDISPONIVEL = { situacao: 'indisponivel' };

const nunca = <T>() => new Promise<T>(() => undefined);
const depois = <T>(ms: number, valor: T) =>
  new Promise<T>((resolver) => setTimeout(() => resolver(valor), ms));

class FonteFalsa implements FonteViaCep {
  readonly buscados: string[] = [];
  responder: () => Promise<RespostaHttp> = () =>
    Promise.resolve({ status: 200, texto: CORPO_CENTRO });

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

describe('ConsultaCepViaCep (ViaCEP com cache no Redis, RNF16; seção 11.9)', () => {
  let fonte: FonteFalsa;
  let cache: CacheFalso;
  let consulta: ConsultaCepViaCep;
  let registro: RegistroFalso;

  beforeEach(() => {
    fonte = new FonteFalsa();
    cache = new CacheFalso();
    consulta = new ConsultaCepViaCep(fonte, cache);
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
  });

  afterEach(() => {
    Logger.overrideLogger(false);
    jest.useRealTimers();
  });

  it('sem cache: consulta o ViaCEP e guarda a resposta em viacep:<cep> por 30 dias', async () => {
    expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);

    expect(fonte.buscados).toEqual([CEP]);
    expect(cache.guardados.get(CHAVE)).toEqual({
      texto: CORPO_CENTRO,
      validade: TRINTA_DIAS_SEGUNDOS,
    });
  });

  it('com cache: responde sem chegar ao ViaCEP', async () => {
    await consulta.consultar(CEP);

    expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);
    expect(fonte.buscados).toEqual([CEP]);
  });

  it('CEP não encontrado também vai para o cache', async () => {
    fonte.responder = () =>
      Promise.resolve({ status: 200, texto: '{"erro": "true"}' });

    expect(await consulta.consultar(CEP)).toEqual({
      situacao: 'nao_encontrado',
    });
    expect(await consulta.consultar(CEP)).toEqual({
      situacao: 'nao_encontrado',
    });
    expect(fonte.buscados).toEqual([CEP]);
  });

  it.each([
    ['status 500', () => Promise.resolve({ status: 500, texto: 'falhou' })],
    ['falha de rede', () => Promise.reject(new Error('ECONNREFUSED'))],
  ])('%s: indisponível, e a falha não é guardada', async (_caso, responder) => {
    fonte.responder = responder;

    expect(await consulta.consultar(CEP)).toEqual(INDISPONIVEL);
    expect(cache.guardados.size).toBe(0);
  });

  it('ViaCEP que não responde em 2 s: indisponível, sem guardar', async () => {
    jest.useFakeTimers();
    fonte.responder = nunca;

    const resultado = consulta.consultar(CEP);
    await jest.advanceTimersByTimeAsync(2000);

    expect(await resultado).toEqual(INDISPONIVEL);
    expect(cache.guardados.size).toBe(0);
  });

  it('ViaCEP que responde antes dos 2 s: vale a resposta', async () => {
    jest.useFakeTimers();
    fonte.responder = () => depois(1999, { status: 200, texto: CORPO_CENTRO });

    const resultado = consulta.consultar(CEP);
    await jest.advanceTimersByTimeAsync(1999);

    expect(await resultado).toEqual(COM_BAIRRO);
  });

  it('cache com texto estragado: consulta o ViaCEP de novo', async () => {
    cache.guardados.set(CHAVE, { texto: '{', validade: 1 });

    expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);
    expect(fonte.buscados).toEqual([CEP]);
  });

  describe('Redis indisponível: segue sem cache (falha aberta) e registra o erro', () => {
    it('leitura que falha: consulta o ViaCEP', async () => {
      cache.ler = () => Promise.reject(new Error('Redis fora do ar'));

      expect(await consulta.consultar(CEP)).toEqual(COM_BAIRRO);
      expect(registro.erros).toEqual([
        expect.stringContaining('Cache do ViaCEP indisponível'),
      ]);
    });

    it('leitura que não responde no tempo curto: consulta o ViaCEP', async () => {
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
