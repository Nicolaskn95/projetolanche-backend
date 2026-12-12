import { Logger } from '@nestjs/common';

import { CONFIGURACAO_TESTE } from '../../../../../apoio/configuracao-teste';
import { subirMercadoPagoSimulado as subirEvolutionSimulada } from '../../../../../apoio/mercado-pago-simulado';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import {
  EnvioSemConfirmacao,
  Indisponivel,
  InstanciaDesconectada,
  InstanciaInexistente,
  NumeroInvalido,
} from '../../../../../../src/modulos/whatsapp/aplicacao/portas/provedor-whatsapp.porta';
import { ProvedorWhatsappEvolution } from '../../../../../../src/modulos/whatsapp/infraestrutura/saida/provedor-whatsapp.evolution';

type Simulada = Awaited<ReturnType<typeof subirEvolutionSimulada>>;

const CHAVE = 'chave-evolution-teste';
const INSTANCIA = 'loja-aaaaaaaaaaaaaaaaaaaaaaaa';
const NUMERO = '5511987654321';

describe('ProvedorWhatsappEvolution contra o servidor HTTP simulado (seção 11.21, RNF04)', () => {
  let simulada: Simulada;
  let provedor: ProvedorWhatsappEvolution;

  const montar = (tempoLimiteMs?: number) =>
    new ProvedorWhatsappEvolution(
      { ...CONFIGURACAO_TESTE.evolution, url: simulada.url, chaveApi: CHAVE },
      tempoLimiteMs,
    );
  const ultima = () => simulada.recebidas.at(-1)!;

  beforeAll(async () => {
    simulada = await subirEvolutionSimulada();
  });
  afterAll(() => simulada.fechar());
  beforeEach(() => {
    simulada.limpar();
    provedor = montar();
  });

  describe('criarInstancia', () => {
    it('cria a instância Baileys, sem QR Code automático, com a chave no cabeçalho', async () => {
      simulada.responder('POST', '/instance/create', {
        status: 201,
        corpo: { instance: { instanceName: INSTANCIA } },
      });

      await provedor.criarInstancia(INSTANCIA);

      expect(ultima().cabecalhos.apikey).toBe(CHAVE);
      expect(ultima().corpo).toEqual({
        instanceName: INSTANCIA,
        integration: 'WHATSAPP-BAILEYS',
        qrcode: false,
      });
    });

    it('conta como sucesso a instância que já existe (403)', async () => {
      simulada.responder('POST', '/instance/create', {
        status: 403,
        corpo: { response: { message: ['already in use'] } },
      });

      await expect(provedor.criarInstancia(INSTANCIA)).resolves.toBeUndefined();
    });

    it.each([500, 401, 400])('responde Indisponivel com %i', async (status) => {
      simulada.responder('POST', '/instance/create', { status });

      await expect(provedor.criarInstancia(INSTANCIA)).rejects.toBeInstanceOf(
        Indisponivel,
      );
    });
  });

  describe('configurarWebhook', () => {
    const caminho = `/webhook/set/${INSTANCIA}`;

    it('registra a URL, só com os eventos de conexão e QR Code, sem base64', async () => {
      simulada.responder('POST', caminho, { status: 201, corpo: {} });

      await provedor.configurarWebhook(INSTANCIA, 'http://api/retorno/token');

      expect(ultima().cabecalhos.apikey).toBe(CHAVE);
      expect(ultima().corpo).toEqual({
        webhook: {
          enabled: true,
          url: 'http://api/retorno/token',
          byEvents: false,
          base64: false,
          events: ['CONNECTION_UPDATE', 'QRCODE_UPDATED'],
        },
      });
    });

    it('instância que sumiu (404) é InstanciaInexistente', async () => {
      simulada.responder('POST', caminho, { status: 404 });

      await expect(
        provedor.configurarWebhook(INSTANCIA, 'http://x'),
      ).rejects.toBeInstanceOf(InstanciaInexistente);
    });

    it.each([500, 401])('responde Indisponivel com %i', async (status) => {
      simulada.responder('POST', caminho, { status });

      await expect(
        provedor.configurarWebhook(INSTANCIA, 'http://x'),
      ).rejects.toBeInstanceOf(Indisponivel);
    });
  });

  describe('gerarQrCode', () => {
    const caminho = `/instance/connect/${INSTANCIA}`;

    it('devolve o código do QR Code', async () => {
      simulada.responder('GET', caminho, {
        status: 200,
        corpo: { code: '2@abc', base64: 'data:image/png;base64,x', count: 1 },
      });

      await expect(provedor.gerarQrCode(INSTANCIA)).resolves.toEqual({
        tipo: 'qr_code',
        codigoQr: '2@abc',
      });
      expect(ultima().cabecalhos.apikey).toBe(CHAVE);
    });

    it.each([{ count: 0 }, { code: '' }, {}])(
      'sem código ainda (%j) devolve codigoQr null',
      async (corpo) => {
        simulada.responder('GET', caminho, { status: 200, corpo });

        await expect(provedor.gerarQrCode(INSTANCIA)).resolves.toEqual({
          tipo: 'qr_code',
          codigoQr: null,
        });
      },
    );

    it('instância já aberta é ja_conectada', async () => {
      simulada.responder('GET', caminho, {
        status: 200,
        corpo: { instance: { instanceName: INSTANCIA, state: 'open' } },
      });

      await expect(provedor.gerarQrCode(INSTANCIA)).resolves.toEqual({
        tipo: 'ja_conectada',
      });
    });

    it('404 e "does not exist" no corpo são InstanciaInexistente', async () => {
      simulada.responder('GET', caminho, { status: 404 });
      await expect(provedor.gerarQrCode(INSTANCIA)).rejects.toBeInstanceOf(
        InstanciaInexistente,
      );

      simulada.responder('GET', caminho, {
        status: 200,
        corpo: {
          error: true,
          message: 'Error: The "x" instance does not exist',
        },
      });
      await expect(provedor.gerarQrCode(INSTANCIA)).rejects.toBeInstanceOf(
        InstanciaInexistente,
      );
    });

    it('outro erro no corpo 200, 5xx e 401 são Indisponivel', async () => {
      simulada.responder('GET', caminho, {
        status: 200,
        corpo: { error: true, message: 'Error: falhou' },
      });
      await expect(provedor.gerarQrCode(INSTANCIA)).rejects.toBeInstanceOf(
        Indisponivel,
      );
      for (const status of [500, 401]) {
        simulada.responder('GET', caminho, { status });
        await expect(provedor.gerarQrCode(INSTANCIA)).rejects.toBeInstanceOf(
          Indisponivel,
        );
      }
    });
  });

  describe('consultarConexao', () => {
    const estado = `/instance/connectionState/${INSTANCIA}`;
    const lista = `/instance/fetchInstances?instanceName=${INSTANCIA}`;

    it('aberta traz o número do ownerJid, sem o sufixo de aparelho', async () => {
      simulada.responder('GET', estado, {
        status: 200,
        corpo: { instance: { instanceName: INSTANCIA, state: 'open' } },
      });
      simulada.responder('GET', lista, {
        status: 200,
        corpo: [{ name: INSTANCIA, ownerJid: `${NUMERO}:3@s.whatsapp.net` }],
      });

      await expect(provedor.consultarConexao(INSTANCIA)).resolves.toEqual({
        estado: 'aberta',
        numero: NUMERO,
      });
      expect(simulada.recebidas.map((r) => r.cabecalhos.apikey)).toEqual([
        CHAVE,
        CHAVE,
      ]);
    });

    it('aberta sem ownerJid devolve número null', async () => {
      simulada.responder('GET', estado, {
        status: 200,
        corpo: { instance: { state: 'open' } },
      });
      simulada.responder('GET', lista, { status: 200, corpo: [{}] });

      await expect(provedor.consultarConexao(INSTANCIA)).resolves.toEqual({
        estado: 'aberta',
        numero: null,
      });
    });

    it('aberta com a lista vazia ou que não é lista devolve número null', async () => {
      simulada.responder('GET', estado, {
        status: 200,
        corpo: { instance: { state: 'open' } },
      });
      simulada.responder('GET', lista, { status: 200, corpo: [] });
      await expect(provedor.consultarConexao(INSTANCIA)).resolves.toEqual({
        estado: 'aberta',
        numero: null,
      });
      simulada.responder('GET', lista, {
        status: 200,
        corpo: { ownerJid: 'x' },
      });
      await expect(provedor.consultarConexao(INSTANCIA)).resolves.toEqual({
        estado: 'aberta',
        numero: null,
      });
    });

    it('usa o wuid quando não há ownerJid', async () => {
      simulada.responder('GET', estado, {
        status: 200,
        corpo: { instance: { state: 'open' } },
      });
      simulada.responder('GET', lista, {
        status: 200,
        corpo: [{ wuid: `${NUMERO}@s.whatsapp.net` }],
      });

      await expect(provedor.consultarConexao(INSTANCIA)).resolves.toEqual({
        estado: 'aberta',
        numero: NUMERO,
      });
    });

    it.each([
      ['connecting', 'conectando'],
      ['close', 'fechada'],
    ])(
      '%s é %s, sem número e sem consultar a lista',
      async (state, esperado) => {
        simulada.responder('GET', estado, {
          status: 200,
          corpo: { instance: { state } },
        });

        await expect(provedor.consultarConexao(INSTANCIA)).resolves.toEqual({
          estado: esperado,
          numero: null,
        });
        expect(simulada.recebidas).toHaveLength(1);
      },
    );

    it('404 é inexistente', async () => {
      simulada.responder('GET', estado, { status: 404 });

      await expect(provedor.consultarConexao(INSTANCIA)).resolves.toEqual({
        estado: 'inexistente',
        numero: null,
      });
    });

    it('estado ausente, 5xx e 401 são Indisponivel', async () => {
      simulada.responder('GET', estado, {
        status: 200,
        corpo: { instance: {} },
      });
      await expect(provedor.consultarConexao(INSTANCIA)).rejects.toBeInstanceOf(
        Indisponivel,
      );
      for (const status of [500, 401]) {
        simulada.responder('GET', estado, { status });
        await expect(
          provedor.consultarConexao(INSTANCIA),
        ).rejects.toBeInstanceOf(Indisponivel);
      }
    });

    it('falha ao ler a lista (5xx) é Indisponivel', async () => {
      simulada.responder('GET', estado, {
        status: 200,
        corpo: { instance: { state: 'open' } },
      });
      simulada.responder('GET', lista, { status: 500 });

      await expect(provedor.consultarConexao(INSTANCIA)).rejects.toBeInstanceOf(
        Indisponivel,
      );
    });
  });

  describe('enviarTexto', () => {
    const caminho = `/message/sendText/${INSTANCIA}`;

    it('envia número, texto e o tempo de "digitando" com a chave no cabeçalho', async () => {
      simulada.responder('POST', caminho, { status: 201, corpo: {} });

      await provedor.enviarTexto(INSTANCIA, NUMERO, 'Olá', 1500);

      expect(ultima().cabecalhos.apikey).toBe(CHAVE);
      expect(ultima().corpo).toEqual({
        number: NUMERO,
        text: 'Olá',
        delay: 1500,
      });
    });

    it('número sem WhatsApp (400 com exists false) é NumeroInvalido', async () => {
      simulada.responder('POST', caminho, {
        status: 400,
        corpo: {
          status: 400,
          error: 'Bad Request',
          response: {
            message: [{ exists: false, jid: `${NUMERO}@s.whatsapp.net` }],
          },
        },
      });

      await expect(
        provedor.enviarTexto(INSTANCIA, NUMERO, 'x', 0),
      ).rejects.toBeInstanceOf(NumeroInvalido);
    });

    it.each([400, 500])(
      'conexão fechada (%i, "Connection Closed") é InstanciaDesconectada',
      async (status) => {
        simulada.responder('POST', caminho, {
          status,
          corpo: { response: { message: 'Connection Closed' } },
        });

        await expect(
          provedor.enviarTexto(INSTANCIA, NUMERO, 'x', 0),
        ).rejects.toBeInstanceOf(InstanciaDesconectada);
      },
    );

    it.each([500, 401, 400])('responde Indisponivel com %i', async (status) => {
      simulada.responder('POST', caminho, { status, corpo: {} });

      await expect(
        provedor.enviarTexto(INSTANCIA, NUMERO, 'x', 0),
      ).rejects.toBeInstanceOf(Indisponivel);
    });
  });

  describe('enviarTexto sem resposta: o texto pode ter saído', () => {
    const caminho = `/message/sendText/${INSTANCIA}`;

    it('tempo esgotado é EnvioSemConfirmacao, não Indisponivel', async () => {
      simulada.responder('POST', caminho, { status: 201, esperaMs: 400 });

      await expect(
        montar(50).enviarTexto(INSTANCIA, NUMERO, 'x', 0),
      ).rejects.toBeInstanceOf(EnvioSemConfirmacao);
    });

    it('o "digitando" entra no tempo limite', async () => {
      simulada.responder('POST', caminho, { status: 201, esperaMs: 200 });

      await expect(
        montar(50).enviarTexto(INSTANCIA, NUMERO, 'x', 1000),
      ).resolves.toBeUndefined();
    });

    it('504 do proxy é EnvioSemConfirmacao', async () => {
      simulada.responder('POST', caminho, { status: 504 });

      await expect(
        provedor.enviarTexto(INSTANCIA, NUMERO, 'x', 0),
      ).rejects.toBeInstanceOf(EnvioSemConfirmacao);
    });

    it('conexão recusada é Indisponivel: o pedido nem chegou', async () => {
      const livre = await subirEvolutionSimulada();
      await livre.fechar();
      const recusada = new ProvedorWhatsappEvolution({
        ...CONFIGURACAO_TESTE.evolution,
        url: livre.url,
      });

      await expect(
        recusada.enviarTexto(INSTANCIA, NUMERO, 'x', 0),
      ).rejects.toBeInstanceOf(Indisponivel);
    });
  });

  describe('respostas fora do formato esperado', () => {
    it('corpo que não é JSON em 200: QR Code sem código, conexão sem número, sem lançar', async () => {
      simulada.responder('GET', `/instance/connect/${INSTANCIA}`, {
        status: 200,
        texto: 'ok',
      });
      await expect(provedor.gerarQrCode(INSTANCIA)).resolves.toEqual({
        tipo: 'qr_code',
        codigoQr: null,
      });

      simulada.responder('GET', `/instance/connect/${INSTANCIA}`, {
        status: 200,
        corpo: { instance: 'open' },
      });
      await expect(provedor.gerarQrCode(INSTANCIA)).resolves.toEqual({
        tipo: 'qr_code',
        codigoQr: null,
      });
    });

    it('estado com corpo que não é JSON: Indisponivel', async () => {
      simulada.responder('GET', `/instance/connectionState/${INSTANCIA}`, {
        status: 200,
        texto: 'ok',
      });

      await expect(provedor.consultarConexao(INSTANCIA)).rejects.toBeInstanceOf(
        Indisponivel,
      );
    });

    it('lista de instâncias com item que não é objeto: número null', async () => {
      simulada.responder('GET', `/instance/connectionState/${INSTANCIA}`, {
        status: 200,
        corpo: { instance: { state: 'open' } },
      });
      simulada.responder(
        'GET',
        `/instance/fetchInstances?instanceName=${INSTANCIA}`,
        { status: 200, corpo: ['texto'] },
      );

      await expect(provedor.consultarConexao(INSTANCIA)).resolves.toEqual({
        estado: 'aberta',
        numero: null,
      });
    });

    it('3xx não é sucesso em nenhuma operação', async () => {
      simulada.responder('POST', '/instance/create', { status: 300 });
      await expect(provedor.criarInstancia(INSTANCIA)).rejects.toBeInstanceOf(
        Indisponivel,
      );
      simulada.responder('POST', `/message/sendText/${INSTANCIA}`, {
        status: 300,
      });
      await expect(
        provedor.enviarTexto(INSTANCIA, NUMERO, 'x', 0),
      ).rejects.toBeInstanceOf(Indisponivel);
    });
  });

  describe('tempo esgotado e rede', () => {
    it('resposta lenta é Indisponivel em toda operação, no tempo limite curto', async () => {
      simulada.responder('GET', `/instance/connectionState/${INSTANCIA}`, {
        status: 200,
        corpo: { instance: { state: 'close' } },
        esperaMs: 300,
      });

      await expect(
        montar(50).consultarConexao(INSTANCIA),
      ).rejects.toBeInstanceOf(Indisponivel);
    });

    it('servidor fora do ar é Indisponivel', async () => {
      const fora = new ProvedorWhatsappEvolution(
        { ...CONFIGURACAO_TESTE.evolution, url: 'http://127.0.0.1:1' },
        500,
      );

      await expect(fora.criarInstancia(INSTANCIA)).rejects.toBeInstanceOf(
        Indisponivel,
      );
    });
  });

  describe('log (RNF08, RNF13)', () => {
    it('um erro da API vai para o log só com status e operação: sem chave, texto, número ou QR Code', async () => {
      const registro = new RegistroFalso();
      Logger.overrideLogger(registro);
      simulada.responder('POST', `/message/sendText/${INSTANCIA}`, {
        status: 400,
        corpo: { response: { message: [{ number: NUMERO, exists: false }] } },
      });
      try {
        await provedor
          .enviarTexto(INSTANCIA, NUMERO, 'texto-secreto', 0)
          .catch(() => {});
      } finally {
        Logger.overrideLogger(false);
      }

      const log = registro.avisos.join('\n');
      expect(log).toContain('400');
      expect(log).toContain('/message/sendText');
      for (const segredo of [CHAVE, NUMERO, 'texto-secreto', INSTANCIA]) {
        expect(log).not.toContain(segredo);
      }
    });
  });

  it('interpretarNotificacao delega à função pura', () => {
    expect(provedor.interpretarNotificacao({ event: 'x' })).toEqual({
      tipo: 'ignorar',
    });
    expect(
      provedor.interpretarNotificacao({
        event: 'connection.update',
        instance: INSTANCIA,
      }),
    ).toEqual({ tipo: 'conexao', instancia: INSTANCIA });
  });
});
