import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { IniciarConexaoWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/iniciar-conexao-whatsapp.caso-de-uso';
import { hashTokenWebhook } from '../../../../../../src/modulos/whatsapp/aplicacao/conexao-whatsapp';
import {
  Indisponivel,
  InstanciaInexistente,
} from '../../../../../../src/modulos/whatsapp/aplicacao/portas/provedor-whatsapp.porta';
import { ConexaoWhatsappLojaMemoria } from '../../../../../apoio/conexao-whatsapp-loja.memoria';
import { ProvedorWhatsappFalso } from '../../../../../apoio/provedor-whatsapp.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const URL_RETORNO = 'http://api.teste';
const T0 = new Date('2026-11-22T10:00:00.000Z');
const T1 = new Date('2026-11-22T10:05:00.000Z');
const T_QUEDA = new Date('2026-11-21T09:00:00.000Z');

describe('IniciarConexaoWhatsapp (RF30, RNF04, seção 11.22)', () => {
  let lojas: ConexaoWhatsappLojaMemoria;
  let provedor: ProvedorWhatsappFalso;
  let relogio: RelogioFixo;
  let tokens: string[];
  let caso: IniciarConexaoWhatsapp;

  const erroDe = (promessa: Promise<unknown>) =>
    promessa.then(
      () => undefined,
      (erro: unknown) => erro,
    );

  beforeEach(() => {
    lojas = new ConexaoWhatsappLojaMemoria();
    lojas.registrar(ANA);
    lojas.registrar(BETO);
    provedor = new ProvedorWhatsappFalso();
    relogio = new RelogioFixo(T0);
    tokens = [
      'token-webhook-00000000000000000000000000001',
      'token-webhook-00000000000000000000000000002',
    ];
    caso = new IniciarConexaoWhatsapp(
      lojas,
      provedor,
      { gerar: () => tokens.shift()! },
      relogio,
      URL_RETORNO,
    );
  });

  it('loja inexistente lança NAO_AUTENTICADO sem chamar o provedor', async () => {
    const erro = await erroDe(
      caso.executar(tenantIdDe('cccccccccccccccccccccccc')),
    );

    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect(erro).toMatchObject({ codigo: 'NAO_AUTENTICADO' });
    expect(provedor.chamadas).toEqual([]);
  });

  it('loja já conectada devolve situação atual com codigoQr null e não chama o provedor nem troca token', async () => {
    lojas.registrar(ANA, {
      instancia: `loja-${ANA}`,
      situacao: 'conectado',
      numero: '5511987654321',
      conectadoEm: T0,
      caiuEm: null,
      tokenWebhookHash: 'hash-existente',
      atualizadoEm: T0,
    });

    const resposta = await caso.executar(ANA);

    expect(resposta).toEqual({
      conexao: {
        situacao: 'conectado',
        numero: '5511987654321',
        conectadoEm: T0.toISOString(),
        caiuEm: null,
      },
      codigoQr: null,
    });
    expect(provedor.chamadas).toEqual([]);
    expect(lojas.lojas.get(ANA)?.tokenWebhookHash).toBe('hash-existente');
  });

  it('sem instância: grava hash do token antes de configurarWebhook, cria loja-<tenantId>, grava conectando e devolve codigoQr', async () => {
    let hashNoMomentoDoWebhook: string | null = null;
    provedor.aoConfigurarWebhook = () => {
      hashNoMomentoDoWebhook = lojas.lojas.get(ANA)?.tokenWebhookHash ?? null;
      return Promise.resolve();
    };
    provedor.aoGerarQrCode = () =>
      Promise.resolve({ tipo: 'qr_code', codigoQr: '2@qrcode-1' });

    const resposta = await caso.executar(ANA);

    const tokenEsperado = 'token-webhook-00000000000000000000000000001';
    const hashEsperado = hashTokenWebhook(tokenEsperado);
    expect(hashNoMomentoDoWebhook).toBe(hashEsperado);
    expect(provedor.chamadas).toEqual([
      { operacao: 'criarInstancia', instancia: `loja-${ANA}` },
      {
        operacao: 'configurarWebhook',
        instancia: `loja-${ANA}`,
        url: `${URL_RETORNO}/api/webhooks/whatsapp/evolution/${tokenEsperado}`,
      },
      { operacao: 'gerarQrCode', instancia: `loja-${ANA}` },
    ]);
    expect(resposta).toEqual({
      conexao: {
        situacao: 'conectando',
        numero: null,
        conectadoEm: null,
        caiuEm: null,
      },
      codigoQr: '2@qrcode-1',
    });
    expect(lojas.lojas.get(ANA)).toMatchObject({
      instancia: `loja-${ANA}`,
      situacao: 'conectando',
      tokenWebhookHash: hashEsperado,
      atualizadoEm: T0,
    });
  });

  it('chamar de novo com instância já existente não recria instância, troca o token e devolve novo QR Code', async () => {
    lojas.registrar(ANA, {
      instancia: `loja-${ANA}`,
      situacao: 'conectando',
      numero: '5511900000000',
      conectadoEm: null,
      caiuEm: T_QUEDA,
      tokenWebhookHash: 'hash-antigo',
      atualizadoEm: T0,
    });
    relogio.avancar(60_000);
    provedor.aoGerarQrCode = () =>
      Promise.resolve({ tipo: 'qr_code', codigoQr: '2@qrcode-novo' });

    const resposta = await caso.executar(ANA);

    const tokenEsperado = 'token-webhook-00000000000000000000000000001';
    expect(provedor.chamadas).toEqual([
      {
        operacao: 'configurarWebhook',
        instancia: `loja-${ANA}`,
        url: `${URL_RETORNO}/api/webhooks/whatsapp/evolution/${tokenEsperado}`,
      },
      { operacao: 'gerarQrCode', instancia: `loja-${ANA}` },
    ]);
    expect(resposta).toEqual({
      conexao: {
        situacao: 'conectando',
        numero: '5511900000000',
        conectadoEm: null,
        caiuEm: T_QUEDA.toISOString(),
      },
      codigoQr: '2@qrcode-novo',
    });
    expect(lojas.lojas.get(ANA)?.tokenWebhookHash).toBe(
      hashTokenWebhook(tokenEsperado),
    );
  });

  it('gerarQrCode ainda sem código devolve codigoQr null e grava conectando', async () => {
    provedor.aoGerarQrCode = () =>
      Promise.resolve({ tipo: 'qr_code', codigoQr: null });

    const resposta = await caso.executar(ANA);

    expect(resposta).toEqual({
      conexao: {
        situacao: 'conectando',
        numero: null,
        conectadoEm: null,
        caiuEm: null,
      },
      codigoQr: null,
    });
    expect(lojas.lojas.get(ANA)?.situacao).toBe('conectando');
  });

  it('InstanciaInexistente em configurarWebhook limpa instância, recria uma vez e segue', async () => {
    lojas.registrar(ANA, { instancia: `loja-${ANA}` });
    let tentativas = 0;
    const eventos: string[] = [];
    const gravarInstanciaOriginal = lojas.gravarInstancia.bind(lojas);
    lojas.gravarInstancia = async (tenantId, instancia) => {
      eventos.push(`gravarInstancia:${String(instancia)}`);
      await gravarInstanciaOriginal(tenantId, instancia);
    };
    provedor.aoConfigurarWebhook = () => {
      tentativas += 1;
      eventos.push(`configurarWebhook:${tentativas}`);
      if (tentativas === 1) return Promise.reject(new InstanciaInexistente());
      return Promise.resolve();
    };
    provedor.aoCriarInstancia = () => {
      eventos.push('criarInstancia');
      return Promise.resolve();
    };
    provedor.aoGerarQrCode = () =>
      Promise.resolve({ tipo: 'qr_code', codigoQr: '2@qrcode-recriado' });

    const resposta = await caso.executar(ANA);

    expect(eventos).toEqual([
      'configurarWebhook:1',
      'gravarInstancia:null',
      'criarInstancia',
      `gravarInstancia:loja-${ANA}`,
      'configurarWebhook:2',
    ]);
    expect(resposta.codigoQr).toBe('2@qrcode-recriado');
    expect(lojas.lojas.get(ANA)?.instancia).toBe(`loja-${ANA}`);
  });

  it('InstanciaInexistente na segunda tentativa de configurarWebhook ou em gerarQrCode vira WHATSAPP_INDISPONIVEL sem mudar situação', async () => {
    lojas.registrar(ANA, {
      instancia: `loja-${ANA}`,
      situacao: 'desconectado',
    });
    provedor.aoConfigurarWebhook = () =>
      Promise.reject(new InstanciaInexistente());

    const erro = await erroDe(caso.executar(ANA));

    expect(erro).toMatchObject({ codigo: 'WHATSAPP_INDISPONIVEL' });
    expect(lojas.lojas.get(ANA)?.situacao).toBe('desconectado');
  });

  it('InstanciaInexistente em gerarQrCode vira WHATSAPP_INDISPONIVEL sem mudar situação', async () => {
    lojas.registrar(ANA, {
      instancia: `loja-${ANA}`,
      situacao: 'desconectado',
    });
    provedor.aoGerarQrCode = () => Promise.reject(new InstanciaInexistente());

    const erro = await erroDe(caso.executar(ANA));

    expect(erro).toMatchObject({ codigo: 'WHATSAPP_INDISPONIVEL' });
    expect(lojas.lojas.get(ANA)?.situacao).toBe('desconectado');
  });

  it('ja_conectada em gerarQrCode consulta conexão, aplica decidirConexaoWhatsapp e devolve conectado sem QR Code', async () => {
    lojas.registrar(ANA, {
      instancia: `loja-${ANA}`,
      situacao: 'conectando',
      caiuEm: T_QUEDA,
      atualizadoEm: T0,
    });
    relogio = new RelogioFixo(T1);
    caso = new IniciarConexaoWhatsapp(
      lojas,
      provedor,
      { gerar: () => tokens.shift()! },
      relogio,
      URL_RETORNO,
    );
    provedor.aoGerarQrCode = () => Promise.resolve({ tipo: 'ja_conectada' });
    provedor.aoConsultarConexao = () =>
      Promise.resolve({ estado: 'aberta', numero: '5511977776666' });

    const resposta = await caso.executar(ANA);

    expect(resposta).toEqual({
      conexao: {
        situacao: 'conectado',
        numero: '5511977776666',
        conectadoEm: T1.toISOString(),
        caiuEm: null,
      },
      codigoQr: null,
    });
    expect(lojas.lojas.get(ANA)).toMatchObject({
      situacao: 'conectado',
      numero: '5511977776666',
      conectadoEm: T1,
      caiuEm: null,
      atualizadoEm: T1,
    });
  });

  it('ja_conectada quando consultarConexao devolve inexistente limpa instância e grava desconectado', async () => {
    lojas.registrar(ANA, {
      instancia: `loja-${ANA}`,
      situacao: 'conectando',
      atualizadoEm: T0,
    });
    provedor.aoGerarQrCode = () => Promise.resolve({ tipo: 'ja_conectada' });
    provedor.aoConsultarConexao = () =>
      Promise.resolve({ estado: 'inexistente', numero: null });

    const resposta = await caso.executar(ANA);

    expect(resposta).toEqual({
      conexao: {
        situacao: 'desconectado',
        numero: null,
        conectadoEm: null,
        caiuEm: null,
      },
      codigoQr: null,
    });
    expect(lojas.lojas.get(ANA)).toMatchObject({
      instancia: null,
      situacao: 'desconectado',
    });
  });

  it('ja_conectada quando consultarConexao devolve fechada para loja desconectado mantém atual sem gravar', async () => {
    lojas.registrar(ANA, {
      instancia: `loja-${ANA}`,
      situacao: 'desconectado',
      atualizadoEm: T0,
    });
    provedor.aoGerarQrCode = () => Promise.resolve({ tipo: 'ja_conectada' });
    provedor.aoConsultarConexao = () =>
      Promise.resolve({ estado: 'fechada', numero: null });

    const resposta = await caso.executar(ANA);

    expect(resposta).toEqual({
      conexao: {
        situacao: 'desconectado',
        numero: null,
        conectadoEm: null,
        caiuEm: null,
      },
      codigoQr: null,
    });
    expect(lojas.lojas.get(ANA)?.atualizadoEm).toBe(T0);
  });

  it.each([
    'criarInstancia',
    'configurarWebhook',
    'gerarQrCode',
    'consultarConexao',
  ] as const)(
    'Indisponivel em %s lança WHATSAPP_INDISPONIVEL sem mudar a situação nem expor segredos',
    async (etapa) => {
      if (etapa !== 'criarInstancia') {
        lojas.registrar(ANA, {
          instancia: `loja-${ANA}`,
          situacao: 'desconectado',
          caiuEm: T_QUEDA,
          atualizadoEm: T0,
        });
      }
      if (etapa === 'criarInstancia') {
        provedor.aoCriarInstancia = () => Promise.reject(new Indisponivel());
      } else if (etapa === 'configurarWebhook') {
        provedor.aoConfigurarWebhook = () => Promise.reject(new Indisponivel());
      } else if (etapa === 'gerarQrCode') {
        provedor.aoGerarQrCode = () => Promise.reject(new Indisponivel());
      } else {
        provedor.aoGerarQrCode = () =>
          Promise.resolve({ tipo: 'ja_conectada' });
        provedor.aoConsultarConexao = () => Promise.reject(new Indisponivel());
      }

      const erro = (await erroDe(caso.executar(ANA))) as ErroAplicacao;

      expect(erro).toBeInstanceOf(ErroAplicacao);
      expect(erro.codigo).toBe('WHATSAPP_INDISPONIVEL');
      expect(erro.message).toBe(
        'Não foi possível falar com o WhatsApp agora. Tente de novo em instantes.',
      );
      expect(erro.message).not.toContain('token-webhook');
      expect(lojas.lojas.get(ANA)).toMatchObject({
        situacao: 'desconectado',
        conectadoEm: null,
        atualizadoEm: etapa === 'criarInstancia' ? null : T0,
      });
    },
  );

  it('erro que não é do provedor segue como está, sem virar WHATSAPP_INDISPONIVEL', async () => {
    const falhaInterna = new Error('falha de banco');
    provedor.aoCriarInstancia = () => Promise.reject(falhaInterna);

    expect(await erroDe(caso.executar(ANA))).toBe(falhaInterna);
  });

  it('corrida: se outra execução gravou conectado enquanto gerarQrCode rodava, devolve conectado com codigoQr null', async () => {
    provedor.aoGerarQrCode = async () => {
      await lojas.gravarSituacao(
        ANA,
        null,
        {
          situacao: 'conectado',
          numero: '5511987654321',
          conectadoEm: T1,
          caiuEm: null,
        },
        T1,
      );
      return { tipo: 'qr_code', codigoQr: '2@qr-atrasado' };
    };

    const resposta = await caso.executar(ANA);

    expect(resposta).toEqual({
      conexao: {
        situacao: 'conectado',
        numero: '5511987654321',
        conectadoEm: T1.toISOString(),
        caiuEm: null,
      },
      codigoQr: null,
    });
  });

  it('corrida: se outra execução gravou conectando antes, devolve o estado atual e o codigoQr gerado', async () => {
    provedor.aoGerarQrCode = async () => {
      await lojas.gravarSituacao(
        ANA,
        null,
        {
          situacao: 'conectando',
          numero: null,
          conectadoEm: null,
          caiuEm: null,
        },
        T1,
      );
      return { tipo: 'qr_code', codigoQr: '2@qr-novo' };
    };

    const resposta = await caso.executar(ANA);

    expect(resposta).toEqual({
      conexao: {
        situacao: 'conectando',
        numero: null,
        conectadoEm: null,
        caiuEm: null,
      },
      codigoQr: '2@qr-novo',
    });
  });

  it('corrida: se a loja sumiu durante a gravação condicional, lança NAO_AUTENTICADO', async () => {
    provedor.aoGerarQrCode = () => {
      lojas.lojas.delete(ANA);
      return Promise.resolve({ tipo: 'qr_code', codigoQr: '2@qr' });
    };

    const erro = await erroDe(caso.executar(ANA));

    expect(erro).toMatchObject({ codigo: 'NAO_AUTENTICADO' });
  });

  it('isolamento (RNF14): iniciar conexão da loja A não altera a loja B', async () => {
    await caso.executar(ANA);

    expect(lojas.lojas.get(BETO)).toMatchObject({
      instancia: null,
      situacao: 'desconectado',
      tokenWebhookHash: null,
    });
  });
});
