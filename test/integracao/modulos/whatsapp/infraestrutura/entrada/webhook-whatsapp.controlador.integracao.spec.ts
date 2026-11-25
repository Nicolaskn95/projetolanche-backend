import { getQueueToken } from '@nestjs/bullmq';
import { Logger, type INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Queue } from 'bullmq';
import type { Model } from 'mongoose';
import type { Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  cargaWhatsappAtualizadoSchema,
  conexaoWhatsappSchema,
  confirmacaoWebhookSchema,
  respostaErroSchema,
  sessaoLojistaSchema,
  type ConexaoWhatsapp,
} from '../../../../../../src/contratos';
import {
  lerConfiguracao,
  type Configuracao,
} from '../../../../../../src/compartilhado/configuracao/configuracao';
import { FILA_CONEXOES_WHATSAPP } from '../../../../../../src/compartilhado/filas/filas';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { MODELO_SESSOES } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/sessoes.esquema';
import { MODELO_USUARIOS } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { AtualizarConexaoWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/atualizar-conexao-whatsapp.caso-de-uso';
import {
  FILA_CONEXOES_WHATSAPP_PORTA,
  type FilaConexoesWhatsapp,
} from '../../../../../../src/modulos/whatsapp/aplicacao/portas/fila-conexoes-whatsapp.porta';
import { PROVEDOR_WHATSAPP } from '../../../../../../src/modulos/whatsapp/aplicacao/portas/provedor-whatsapp.porta';
import { ProvedorWhatsappEvolution } from '../../../../../../src/modulos/whatsapp/infraestrutura/saida/provedor-whatsapp.evolution';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { subirMercadoPagoSimulado as subirEvolutionSimulada } from '../../../../../apoio/mercado-pago-simulado';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import {
  aguardar,
  conectado,
  conectar,
  escutar,
  eventos,
  semEvento,
} from '../../../../../apoio/tempo-real-teste';

type Simulada = Awaited<ReturnType<typeof subirEvolutionSimulada>>;

interface Lojista {
  token: string;
  lojaId: string;
  instancia: string;
}

const TEMPO_LIMITE_TESTE_MS = 100;
const T0 = new Date('2026-11-22T10:00:00.000Z');
const TOKEN_INEXISTENTE = 'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz';

describe('webhook da Evolution API, situação e varredura (aplicação inteira, MongoDB, Redis, Socket.io e Evolution API simulada)', () => {
  let app: INestApplication<App>;
  let base: string;
  let simulada: Simulada;
  let relogio: RelogioFixo;
  let configuracao: Configuracao;
  let filaConexoes: Queue;
  let produtorFila: FilaConexoesWhatsapp;
  let atualizarCaso: AtualizarConexaoWhatsapp;
  let provedorWhatsapp: ProvedorWhatsappEvolution;
  let ana: Lojista;
  let beto: Lojista;
  const abertos: Socket[] = [];

  async function cadastrar(prefixo: string): Promise<Lojista> {
    const resposta = await request(app.getHttpServer())
      .post('/api/autenticacao/cadastro')
      .send({
        nome: `Dono ${prefixo}`,
        email: `${prefixo}@exemplo.com`,
        senha: 'senha-forte-123',
        nomeLoja: `Lanche ${prefixo}`,
        slug: `lanche-wh-${prefixo}`,
      })
      .expect(201);
    const sessao = sessaoLojistaSchema.parse(resposta.body);
    return {
      token: sessao.tokenAcesso,
      lojaId: sessao.loja.id,
      instancia: `loja-${sessao.loja.id}`,
    };
  }

  const modelo = <T>(nome: string) =>
    app.get<Model<T>>(getModelToken(nome), { strict: false });
  const lojas = () => modelo<DocumentoLoja>(MODELO_LOJAS);
  const documentoDaLoja = (lojista: Lojista) =>
    lojas().findById(lojista.lojaId).lean();

  async function doPainel(lojista: Lojista): Promise<Socket> {
    const socket = conectar(base, '/painel', { tokenAcesso: lojista.token });
    abertos.push(socket);
    return conectado(socket);
  }

  function configurarSimuladaPara(instancia: string, codigoQr = '2@qr-1') {
    simulada.responder('POST', '/instance/create', {
      status: 201,
      corpo: { instance: { instanceName: instancia } },
    });
    simulada.responder('POST', `/webhook/set/${instancia}`, {
      status: 201,
      corpo: {},
    });
    simulada.responder('GET', `/instance/connect/${instancia}`, {
      status: 200,
      corpo: { code: codigoQr },
    });
  }

  function simularEstadoEvolution(
    instancia: string,
    state: 'open' | 'connecting' | 'close' | null,
    numero = '5511987654321',
  ): void {
    if (state === null) {
      simulada.responder('GET', `/instance/connectionState/${instancia}`, {
        status: 404,
        corpo: {},
      });
      return;
    }
    simulada.responder('GET', `/instance/connectionState/${instancia}`, {
      status: 200,
      corpo: { instance: { state } },
    });
    if (state === 'open') {
      simulada.responder(
        'GET',
        `/instance/fetchInstances?instanceName=${encodeURIComponent(instancia)}`,
        {
          status: 200,
          corpo: [{ ownerJid: `${numero}@s.whatsapp.net` }],
        },
      );
    }
  }

  /** Inicia conexão pelo painel e devolve o token real extraído da URL enviada ao simulado. */
  async function iniciarEDescobrirToken(
    lojista: Lojista,
    codigoQr = '2@qr-1',
  ): Promise<string> {
    configurarSimuladaPara(lojista.instancia, codigoQr);
    await request(app.getHttpServer())
      .post('/api/painel/whatsapp/conexao')
      .set('Authorization', `Bearer ${lojista.token}`)
      .expect(200);
    const chamada = [...simulada.recebidas]
      .reverse()
      .find((c) => c.caminho === `/webhook/set/${lojista.instancia}`);
    const url = (chamada?.corpo as { webhook: { url: string } }).webhook.url;
    const prefixo = `${configuracao.evolution.urlRetorno}/api/webhooks/whatsapp/evolution/`;
    return url.slice(prefixo.length);
  }

  function chamarWebhook(
    token: string,
    corpo: string | object | undefined = {},
  ) {
    return request(app.getHttpServer())
      .post(`/api/webhooks/whatsapp/evolution/${token}`)
      .send(corpo);
  }

  async function obterPainel(lojista: Lojista): Promise<ConexaoWhatsapp> {
    const resposta = await request(app.getHttpServer())
      .get('/api/painel/whatsapp')
      .set('Authorization', `Bearer ${lojista.token}`)
      .expect(200);
    return conexaoWhatsappSchema.parse(resposta.body);
  }

  async function esperar(condicao: () => Promise<boolean>): Promise<void> {
    const limite = Date.now() + 8000;
    while (!(await condicao())) {
      if (Date.now() > limite) throw new Error('A condição não veio a tempo.');
      await new Promise((resolver) => setTimeout(resolver, 40));
    }
  }

  function erroDa(resposta: request.Response, status: number, codigo: string) {
    expect(resposta.status).toBe(status);
    const erro = respostaErroSchema.parse(resposta.body);
    expect(erro.codigo).toBe(codigo);
    return erro;
  }

  beforeAll(async () => {
    simulada = await subirEvolutionSimulada();
    relogio = new RelogioFixo(T0);
    const baseConfig = lerConfiguracao(process.env);
    configuracao = {
      ...baseConfig,
      evolution: { ...baseConfig.evolution, url: simulada.url },
    };
    provedorWhatsapp = new ProvedorWhatsappEvolution(
      configuracao.evolution,
      TEMPO_LIMITE_TESTE_MS,
    );
    app = await subirAplicacao(configuracao, relogio, [
      [PROVEDOR_WHATSAPP, provedorWhatsapp],
    ]);
    base = await escutar(app);
    filaConexoes = app.get(getQueueToken(FILA_CONEXOES_WHATSAPP), {
      strict: false,
    });
    produtorFila = app.get(FILA_CONEXOES_WHATSAPP_PORTA, { strict: false });
    atualizarCaso = app.get(AtualizarConexaoWhatsapp, { strict: false });
  });

  beforeEach(async () => {
    for (const nome of [MODELO_LOJAS, MODELO_USUARIOS, MODELO_SESSOES]) {
      const m = modelo<unknown>(nome);
      await m.init();
      await m.deleteMany({});
    }
    await filaConexoes.obliterate({ force: true });
    simulada.limpar();
    ana = await cadastrar('ana');
    beto = await cadastrar('beto');
  });

  afterEach(() => {
    abertos.splice(0).forEach((socket) => socket.close());
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await filaConexoes.obliterate({ force: true });
    await app.close();
    await simulada.fechar();
  });

  describe('segurança e validação da rota (RNF08, RNF02)', () => {
    it.each([
      ['curto', 'token-curto', 400, 'VALIDACAO'],
      ['caracteres inválidos', `${'a'.repeat(42)}!`, 400, 'VALIDACAO'],
      ['inexistente', TOKEN_INEXISTENTE, 401, 'TOKEN_WEBHOOK_INVALIDO'],
    ] as const)(
      'token %s: responde %i %s sem ler o corpo, sem enfileirar e sem vazar segredo no log',
      async (_caso, token, status, codigo) => {
        const registro = new RegistroFalso();
        Logger.overrideLogger(registro);
        try {
          const interpretar = jest.spyOn(
            provedorWhatsapp,
            'interpretarNotificacao',
          );
          const enfileirar = jest.spyOn(
            produtorFila,
            'enfileirarAtualizarConexao',
          );
          const enfileirarQr = jest.spyOn(produtorFila, 'enfileirarQrCode');

          const resposta = await chamarWebhook(token, {
            event: 'CONNECTION_UPDATE',
            instance: ana.instancia,
          });

          const erro = erroDa(resposta, status, codigo);
          expect(interpretar).not.toHaveBeenCalled();
          expect(enfileirar).not.toHaveBeenCalled();
          expect(enfileirarQr).not.toHaveBeenCalled();
          const registrado = [
            JSON.stringify(erro),
            ...registro.avisos,
            ...registro.erros,
          ].join('\n');
          expect(registrado).not.toContain(token);
          expect(registrado).not.toContain('CONNECTION_UPDATE');
        } finally {
          Logger.overrideLogger(false);
        }
      },
    );

    it('token anterior substituído por um QR Code novo é recusado com TOKEN_WEBHOOK_INVALIDO', async () => {
      const tokenAntigo = await iniciarEDescobrirToken(ana, '2@qr-1');
      const tokenNovo = await iniciarEDescobrirToken(ana, '2@qr-2');
      expect(tokenNovo).not.toBe(tokenAntigo);
      simularEstadoEvolution(ana.instancia, 'open');

      erroDa(
        await chamarWebhook(tokenAntigo, {
          event: 'CONNECTION_UPDATE',
          instance: ana.instancia,
        }),
        401,
        'TOKEN_WEBHOOK_INVALIDO',
      );
      await semEvento();

      expect((await obterPainel(ana)).situacao).toBe('conectando');
    });

    it('sem limite de requisições: chamadas seguidas não respondem 429', async () => {
      const token = await iniciarEDescobrirToken(ana);
      for (let i = 0; i < 12; i += 1) {
        const resposta = await chamarWebhook(token, {
          event: 'MESSAGES_UPSERT',
          instance: ana.instancia,
        });
        expect(resposta.status).toBe(200);
      }
    });

    it('outro evento ou instância diferente da gravada: 200 { recebido: true }, sem enfileirar', async () => {
      const token = await iniciarEDescobrirToken(ana);
      const enfileirar = jest.spyOn(produtorFila, 'enfileirarAtualizarConexao');
      const enfileirarQr = jest.spyOn(produtorFila, 'enfileirarQrCode');

      const outroEvento = await chamarWebhook(token, {
        event: 'MESSAGES_UPSERT',
        instance: ana.instancia,
      });
      const outraInstancia = await chamarWebhook(token, {
        event: 'CONNECTION_UPDATE',
        instance: beto.instancia,
      });

      expect(confirmacaoWebhookSchema.parse(outroEvento.body)).toEqual({
        recebido: true,
      });
      expect(confirmacaoWebhookSchema.parse(outraInstancia.body)).toEqual({
        recebido: true,
      });
      expect(enfileirar).not.toHaveBeenCalled();
      expect(enfileirarQr).not.toHaveBeenCalled();
    });

    it('fila fora do ar: responde 500 ERRO_INTERNO sem vazar token ou QR Code', async () => {
      const registro = new RegistroFalso();
      Logger.overrideLogger(registro);
      try {
        const token = await iniciarEDescobrirToken(ana);
        jest
          .spyOn(produtorFila, 'enfileirarQrCode')
          .mockRejectedValue(
            new Error('Falha ao enfileirar qr-code: Redis fora'),
          );

        const erro = erroDa(
          await chamarWebhook(token, {
            event: 'QRCODE_UPDATED',
            instance: ana.instancia,
            data: { qrcode: { code: '2@qr-secreto-500' } },
          }),
          500,
          'ERRO_INTERNO',
        );

        const registrado = [
          JSON.stringify(erro),
          ...registro.avisos,
          ...registro.erros,
        ].join('\n');
        expect(registrado).not.toContain(token);
        expect(registrado).not.toContain('2@qr-secreto-500');
      } finally {
        Logger.overrideLogger(false);
      }
    });
  });

  describe('RF30: conexão, queda, reconexão e QR Code em tempo real', () => {
    it('aceite RF30 (ler QR Code -> conectado) e (desconectar -> alerta caiuEm) e reconectar limpa caiuEm', async () => {
      const token = await iniciarEDescobrirToken(ana);
      const recebidosAna = eventos(await doPainel(ana), 'whatsapp:atualizado');
      const recebidosBeto = eventos(
        await doPainel(beto),
        'whatsapp:atualizado',
      );

      // 1. Ler QR Code -> conectado
      relogio.avancar(60_000);
      const tConectado = relogio.agora();
      simularEstadoEvolution(ana.instancia, 'open', '5511987654321');
      await chamarWebhook(token, {
        event: 'CONNECTION_UPDATE',
        instance: ana.instancia,
      }).expect(200);

      await esperar(
        async () => (await obterPainel(ana)).situacao === 'conectado',
      );
      await aguardar(() => recebidosAna.length >= 1);

      expect(await obterPainel(ana)).toEqual({
        situacao: 'conectado',
        numero: '5511987654321',
        conectadoEm: tConectado.toISOString(),
        caiuEm: null,
      });
      expect(cargaWhatsappAtualizadoSchema.parse(recebidosAna[0])).toEqual({
        conexao: {
          situacao: 'conectado',
          numero: '5511987654321',
          conectadoEm: tConectado.toISOString(),
          caiuEm: null,
        },
        codigoQr: null,
      });

      // 2. Desconectar o aparelho -> desconectado com caiuEm
      relogio.avancar(60_000);
      const tQueda = relogio.agora();
      simularEstadoEvolution(ana.instancia, 'close');
      await chamarWebhook(token, {
        event: 'CONNECTION_UPDATE',
        instance: ana.instancia,
      }).expect(200);

      await esperar(
        async () => (await obterPainel(ana)).situacao === 'desconectado',
      );
      await aguardar(() => recebidosAna.length >= 2);

      expect(await obterPainel(ana)).toEqual({
        situacao: 'desconectado',
        numero: '5511987654321',
        conectadoEm: null,
        caiuEm: tQueda.toISOString(),
      });
      expect(cargaWhatsappAtualizadoSchema.parse(recebidosAna[1])).toEqual({
        conexao: {
          situacao: 'desconectado',
          numero: '5511987654321',
          conectadoEm: null,
          caiuEm: tQueda.toISOString(),
        },
        codigoQr: null,
      });

      // 3. Reconectar limpa caiuEm
      relogio.avancar(60_000);
      const tokenReconexao = await iniciarEDescobrirToken(ana);
      expect((await obterPainel(ana)).caiuEm).toBe(tQueda.toISOString());
      relogio.avancar(60_000);
      const tReconectado = relogio.agora();
      simularEstadoEvolution(ana.instancia, 'open', '5511999998888');
      await chamarWebhook(tokenReconexao, {
        event: 'CONNECTION_UPDATE',
        instance: ana.instancia,
      }).expect(200);

      await esperar(
        async () => (await obterPainel(ana)).situacao === 'conectado',
      );
      await aguardar(() => recebidosAna.length >= 3);

      expect(await obterPainel(ana)).toEqual({
        situacao: 'conectado',
        numero: '5511999998888',
        conectadoEm: tReconectado.toISOString(),
        caiuEm: null,
      });
      // RNF14: nada chegou para Beto
      await semEvento();
      expect(recebidosBeto).toEqual([]);
    });

    it('QR Code: em conectando emite codigoQr, não grava no banco e não deixa job no Redis; fora de conectando não emite', async () => {
      const token = await iniciarEDescobrirToken(ana, '2@qr-inicial');
      const recebidosAna = eventos(await doPainel(ana), 'whatsapp:atualizado');

      await chamarWebhook(token, {
        event: 'QRCODE_UPDATED',
        instance: ana.instancia,
        data: { qrcode: { code: '2@qr-trocado-socket' } },
      }).expect(200);

      await aguardar(() => recebidosAna.length >= 1);
      expect(cargaWhatsappAtualizadoSchema.parse(recebidosAna[0])).toEqual({
        conexao: {
          situacao: 'conectando',
          numero: null,
          conectadoEm: null,
          caiuEm: null,
        },
        codigoQr: '2@qr-trocado-socket',
      });

      // Não gravou QR no banco e job não ficou no Redis
      const doc = await documentoDaLoja(ana);
      expect(JSON.stringify(doc)).not.toContain('2@qr-trocado-socket');
      await esperar(
        async () =>
          (
            await filaConexoes.getJobs([
              'completed',
              'failed',
              'waiting',
              'active',
            ])
          ).length === 0,
      );

      // Loja passa a conectado -> QRCODE_UPDATED não emite mais
      relogio.avancar(60_000);
      simularEstadoEvolution(ana.instancia, 'open');
      await chamarWebhook(token, {
        event: 'CONNECTION_UPDATE',
        instance: ana.instancia,
      }).expect(200);
      await aguardar(() => recebidosAna.length >= 2);

      await chamarWebhook(token, {
        event: 'QRCODE_UPDATED',
        instance: ana.instancia,
        data: { qrcode: { code: '2@qr-ignorado-conectado' } },
      }).expect(200);
      await semEvento();

      expect(recebidosAna).toHaveLength(2);
    });
  });

  describe('idempotência, indisponibilidade e varredura (RNF02, RNF14)', () => {
    it('mesma notificação 3 vezes, dois jobs simultâneos e notificações fora de ordem', async () => {
      const token = await iniciarEDescobrirToken(ana);
      const recebidosAna = eventos(await doPainel(ana), 'whatsapp:atualizado');

      // 1. Mesma notificação 3 vezes via webhook
      relogio.avancar(60_000);
      simularEstadoEvolution(ana.instancia, 'open', '5511987654321');
      for (let i = 0; i < 3; i += 1) {
        await chamarWebhook(token, {
          event: 'CONNECTION_UPDATE',
          instance: ana.instancia,
        }).expect(200);
      }
      await esperar(
        async () => (await obterPainel(ana)).situacao === 'conectado',
      );
      await semEvento();
      expect(recebidosAna).toHaveLength(1);

      // 2. Dois jobs atualizar-conexao exatamente ao mesmo tempo na queda
      relogio.avancar(60_000);
      simularEstadoEvolution(ana.instancia, 'close');
      await Promise.all([
        atualizarCaso.executar(tenantIdDe(ana.lojaId)),
        atualizarCaso.executar(tenantIdDe(ana.lojaId)),
      ]);
      await semEvento();
      expect(recebidosAna).toHaveLength(2);
      expect((await obterPainel(ana)).situacao).toBe('desconectado');

      // 3. Notificação fora de ordem: corpo diz 'close', mas Evolution informa 'open'
      relogio.avancar(60_000);
      simularEstadoEvolution(ana.instancia, 'open', '5511987654321');
      await chamarWebhook(token, {
        event: 'CONNECTION_UPDATE',
        instance: ana.instancia,
        data: { state: 'close' },
      }).expect(200);
      await esperar(
        async () => (await obterPainel(ana)).situacao === 'conectado',
      );
      expect((await obterPainel(ana)).situacao).toBe('conectado');
    });

    it('Indisponivel na consulta: o job falha (vai para nova tentativa) e a situação não muda', async () => {
      const token = await iniciarEDescobrirToken(ana);
      const recebidosAna = eventos(await doPainel(ana), 'whatsapp:atualizado');
      simulada.responder('GET', `/instance/connectionState/${ana.instancia}`, {
        status: 503,
      });

      await chamarWebhook(token, {
        event: 'CONNECTION_UPDATE',
        instance: ana.instancia,
      }).expect(200);

      await esperar(async () => {
        const atrasados = await filaConexoes.getDelayed();
        return atrasados.some(
          (j) => j.name === 'atualizar-conexao' && j.attemptsMade >= 1,
        );
      });

      expect((await obterPainel(ana)).situacao).toBe('conectando');
      await semEvento();
      expect(recebidosAna).toEqual([]);
    });

    it('varredura: webhook perdido com close na Evolution leva loja conectado a desconectado com caiuEm; desconectado não é consultado', async () => {
      const caio = await cadastrar('caio');
      const tokenAna = await iniciarEDescobrirToken(ana);
      await iniciarEDescobrirToken(beto);

      // Ana conecta
      relogio.avancar(60_000);
      simularEstadoEvolution(ana.instancia, 'open', '5511987654321');
      await chamarWebhook(tokenAna, {
        event: 'CONNECTION_UPDATE',
        instance: ana.instancia,
      }).expect(200);
      await esperar(
        async () => (await obterPainel(ana)).situacao === 'conectado',
      );

      const recebidosAna = eventos(await doPainel(ana), 'whatsapp:atualizado');
      simulada.limpar();

      // Webhook se perde: Evolution muda Ana para close e Beto continua connecting; Caio está desconectado
      relogio.avancar(60_000);
      const tQueda = relogio.agora();
      simularEstadoEvolution(ana.instancia, 'close');
      simularEstadoEvolution(beto.instancia, 'connecting');

      await filaConexoes.add('varrer-conexoes', {});

      await esperar(
        async () => (await obterPainel(ana)).situacao === 'desconectado',
      );
      await aguardar(() => recebidosAna.length >= 1);

      expect(await obterPainel(ana)).toEqual({
        situacao: 'desconectado',
        numero: '5511987654321',
        conectadoEm: null,
        caiuEm: tQueda.toISOString(),
      });
      expect(recebidosAna).toHaveLength(1);
      expect((await obterPainel(beto)).situacao).toBe('conectando');

      const consultadas = simulada.recebidas.map((c) => c.caminho);
      expect(consultadas).toContain(
        `/instance/connectionState/${ana.instancia}`,
      );
      expect(consultadas).toContain(
        `/instance/connectionState/${beto.instancia}`,
      );
      expect(consultadas).not.toContain(
        `/instance/connectionState/${caio.instancia}`,
      );
    });
  });
});
