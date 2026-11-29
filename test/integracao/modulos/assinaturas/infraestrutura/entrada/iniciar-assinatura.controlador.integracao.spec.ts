import { createHmac } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  confirmacaoWebhookSchema,
  inicioAssinaturaSchema,
  planoSchema,
  type Plano,
} from '../../../../../../src/contratos';
import { lerConfiguracao } from '../../../../../../src/compartilhado/configuracao/configuracao';
import { ProcessarNotificacaoAssinatura } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/processar-notificacao-assinatura.caso-de-uso';
import {
  MODELO_ASSINATURAS,
  type DocumentoAssinatura,
} from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/assinaturas.esquema';
import {
  MODELO_COBRANCAS_ASSINATURA,
  type DocumentoCobrancaAssinatura,
} from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/cobrancas-assinatura.esquema';
import { MODELO_PLANOS } from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/planos.esquema';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { subirMercadoPagoSimulado } from '../../../../../apoio/mercado-pago-simulado';
import {
  clientePainel,
  erroDa,
  tokenSuperAdmin,
} from '../../../../../apoio/painel-http-teste';

type Simulado = Awaited<ReturnType<typeof subirMercadoPagoSimulado>>;

const SEGREDO = 'segredo-webhook-assinatura-teste';
const WEBHOOK = '/api/webhooks/assinaturas/mercado-pago';
const DIA_MS = 24 * 60 * 60 * 1000;

describe('assinar um plano e cobrança recorrente (B47; aplicação inteira, MongoDB e Redis de teste, Mercado Pago simulado)', () => {
  let app: INestApplication<App>;
  let simulado: Simulado;
  let painel: ReturnType<typeof clientePainel>;
  let assinaturas: Model<DocumentoAssinatura>;
  let cobrancas: Model<DocumentoCobrancaAssinatura>;
  let lojas: Model<DocumentoLoja>;
  let processar: ProcessarNotificacaoAssinatura;
  let plano: Plano;
  let admin: string;

  const criados = () =>
    simulado.recebidas.filter(
      (r) => r.metodo === 'POST' && r.caminho === '/preapproval',
    );
  const cancelados = () =>
    simulado.recebidas
      .filter((r) => r.metodo === 'PUT')
      .map((r) => r.caminho.replace('/preapproval/', ''));
  const assinar = (token: string | undefined, corpo: object) =>
    painel.chamar('post', '', token, corpo);

  function responderCriacao(...ids: string[]): void {
    let i = 0;
    simulado.responder('POST', '/preapproval', {
      status: 201,
      get corpo() {
        const id = ids[Math.min(i, ids.length - 1)];
        i += 1;
        return { id, init_point: `https://mp.teste/checkout/${id}` };
      },
    });
  }

  function responderAssinatura(
    id: string,
    status: string,
    proxima: string | null,
  ): void {
    simulado.responder('GET', `/preapproval/${id}`, {
      status: 200,
      corpo: { id, status, next_payment_date: proxima },
    });
  }

  function responderCobranca(
    id: string,
    idAssinatura: string,
    debito: string,
    status = 'approved',
    valor = 99,
  ): void {
    simulado.responder('GET', `/authorized_payments/${id}`, {
      status: 200,
      corpo: {
        id: Number(id),
        preapproval_id: idAssinatura,
        transaction_amount: valor,
        debit_date: debito,
        date_created: debito,
        payment: { id: 1, status },
      },
    });
  }

  const tenantIdDe = async (slug: string) =>
    (await lojas.findOne({ slug }).lean())!._id;

  const assinaturaDa = async (slug: string) => {
    const tenantId = await tenantIdDe(slug);
    return (await assinaturas.findOne({ tenantId }).lean())!;
  };

  beforeAll(async () => {
    simulado = await subirMercadoPagoSimulado();
    const configuracao = lerConfiguracao(process.env);
    app = await subirAplicacao({
      mercadoPago: { ...configuracao.mercadoPago, urlApi: simulado.url },
      mercadoPagoAssinatura: {
        tokenAcesso: 'token-saas-teste',
        segredoWebhook: SEGREDO,
      },
    });
    painel = clientePainel(app, '/api/painel/assinatura');
    assinaturas = app.get(getModelToken(MODELO_ASSINATURAS), { strict: false });
    cobrancas = app.get(getModelToken(MODELO_COBRANCAS_ASSINATURA), {
      strict: false,
    });
    lojas = app.get(getModelToken(MODELO_LOJAS), { strict: false });
    processar = app.get(ProcessarNotificacaoAssinatura, { strict: false });
    admin = tokenSuperAdmin();
  });

  beforeEach(async () => {
    await painel.limpar(
      MODELO_ASSINATURAS,
      MODELO_PLANOS,
      MODELO_COBRANCAS_ASSINATURA,
    );
    simulado.limpar();
    plano = planoSchema.parse(
      (
        await request(app.getHttpServer())
          .post('/api/admin/planos')
          .set('Authorization', `Bearer ${admin}`)
          .send({ nome: 'Pro', valorMensal: 9900 })
          .expect(201)
      ).body,
    );
  });

  afterAll(async () => {
    await app.close();
    await simulado.fechar();
  });

  describe('POST /api/painel/assinatura (rotaIniciarAssinatura)', () => {
    it('sem token: 401 NAO_AUTENTICADO', async () => {
      erroDa(
        await assinar(undefined, { planoId: plano.id }),
        401,
        'NAO_AUTENTICADO',
      );
    });

    it('com token de Super Admin: 403 ACESSO_NEGADO', async () => {
      erroDa(await assinar(admin, { planoId: plano.id }), 403, 'ACESSO_NEGADO');
    });

    it('corpo inválido: 400 VALIDACAO', async () => {
      const token = await painel.cadastrar('ana');

      erroDa(await assinar(token, { planoId: 'x' }), 400, 'VALIDACAO');
    });

    it('RF32: assina, grava aguardando autorização com o valor do plano e devolve a página; no teste, a cobrança começa no fim do teste', async () => {
      const token = await painel.cadastrar('ana');
      responderCriacao('pre-1');

      const resposta = await assinar(token, { planoId: plano.id });

      expect(resposta.status).toBe(200);
      expect(inicioAssinaturaSchema.parse(resposta.body)).toEqual({
        urlPagamento: 'https://mp.teste/checkout/pre-1',
      });
      expect(resposta.body).toEqual({
        urlPagamento: 'https://mp.teste/checkout/pre-1',
      });
      const gravada = await assinaturaDa('lanche-ana');
      expect(gravada).toMatchObject({
        situacao: 'aguardando_autorizacao',
        valorMensal: 9900,
        idMercadoPago: 'pre-1',
        proximaCobrancaEm: null,
      });
      expect(gravada.planoId?.toString()).toBe(plano.id);
      const [criacao] = criados();
      expect(criacao.cabecalhos.authorization).toBe('Bearer token-saas-teste');
      expect(criacao.corpo).toMatchObject({
        reason: 'Mensalidade Pro',
        external_reference: gravada.tenantId.toString(),
        payer_email: 'ana@exemplo.com',
        back_url: 'http://localhost:3000/painel/assinatura',
        status: 'pending',
        auto_recurring: {
          transaction_amount: 99,
          currency_id: 'BRL',
          start_date: gravada.fimTeste.toISOString(),
        },
      });
    });

    it('depois do fim do teste a cobrança é na hora (sem start_date)', async () => {
      const token = await painel.cadastrar('ana');
      const tenantId = await tenantIdDe('lanche-ana');
      await assinaturas.updateOne(
        { tenantId },
        { fimTeste: new Date(Date.now() - DIA_MS) },
      );
      responderCriacao('pre-1');

      expect((await assinar(token, { planoId: plano.id })).status).toBe(200);

      expect(
        (criados()[0].corpo as { auto_recurring: object }).auto_recurring,
      ).not.toHaveProperty('start_date');
    });

    it('plano inexistente ou inativo: 404 PLANO_NAO_ENCONTRADO', async () => {
      const token = await painel.cadastrar('ana');
      await request(app.getHttpServer())
        .patch(`/api/admin/planos/${plano.id}/ativo`)
        .set('Authorization', `Bearer ${admin}`)
        .send({ ativo: false })
        .expect(200);

      erroDa(
        await assinar(token, { planoId: plano.id }),
        404,
        'PLANO_NAO_ENCONTRADO',
      );
      erroDa(
        await assinar(token, { planoId: 'ffffffffffffffffffffffff' }),
        404,
        'PLANO_NAO_ENCONTRADO',
      );
      expect(criados()).toHaveLength(0);
    });

    it('Mercado Pago fora: 503 COBRANCA_ASSINATURA_INDISPONIVEL sem gravar nada', async () => {
      const token = await painel.cadastrar('ana');
      simulado.responder('POST', '/preapproval', { status: 500 });

      erroDa(
        await assinar(token, { planoId: plano.id }),
        503,
        'COBRANCA_ASSINATURA_INDISPONIVEL',
      );
      expect(await assinaturaDa('lanche-ana')).toMatchObject({
        situacao: 'sem_assinatura',
        idMercadoPago: null,
        planoId: null,
      });
    });

    it('E6-6 (a): já autorizada, 409 ASSINATURA_JA_AUTORIZADA sem chamar o Mercado Pago', async () => {
      const token = await painel.cadastrar('ana');
      const tenantId = await tenantIdDe('lanche-ana');
      await assinaturas.updateOne(
        { tenantId },
        { situacao: 'autorizada', idMercadoPago: 'pre-0' },
      );

      erroDa(
        await assinar(token, { planoId: plano.id }),
        409,
        'ASSINATURA_JA_AUTORIZADA',
      );
      expect(simulado.recebidas).toHaveLength(0);
    });

    it('E6-6 (a): pendente, cancela a anterior no Mercado Pago e grava a nova; falha no cancelamento não muda nada', async () => {
      const token = await painel.cadastrar('ana');
      responderCriacao('pre-1', 'pre-2');
      await assinar(token, { planoId: plano.id });
      simulado.responder('PUT', '/preapproval/pre-1', { status: 500 });

      erroDa(
        await assinar(token, { planoId: plano.id }),
        503,
        'COBRANCA_ASSINATURA_INDISPONIVEL',
      );
      expect((await assinaturaDa('lanche-ana')).idMercadoPago).toBe('pre-1');

      simulado.responder('PUT', '/preapproval/pre-1', {
        status: 200,
        corpo: { status: 'cancelled' },
      });
      expect((await assinar(token, { planoId: plano.id })).status).toBe(200);
      expect((await assinaturaDa('lanche-ana')).idMercadoPago).toBe('pre-2');
      expect(cancelados()).toEqual(['pre-1', 'pre-1']);
    });

    it('duas requisições ao mesmo tempo: uma assinatura gravada e a outra cancelada no Mercado Pago', async () => {
      const token = await painel.cadastrar('ana');
      responderCriacao('pre-a', 'pre-b');
      simulado.responder('PUT', '/preapproval/pre-a', {
        status: 200,
        corpo: {},
      });
      simulado.responder('PUT', '/preapproval/pre-b', {
        status: 200,
        corpo: {},
      });

      const respostas = await Promise.all([
        assinar(token, { planoId: plano.id }),
        assinar(token, { planoId: plano.id }),
      ]);

      expect(respostas.map((r) => r.status).sort()).toEqual([200, 503]);
      const gravada = (await assinaturaDa('lanche-ana')).idMercadoPago!;
      expect(['pre-a', 'pre-b']).toContain(gravada);
      expect(cancelados()).toEqual([gravada === 'pre-a' ? 'pre-b' : 'pre-a']);
    });

    it('aceite do RF31 e E6-5 (a): editar o valor ou desativar o plano não muda quem já assinou; quem assina depois paga o valor novo', async () => {
      const ana = await painel.cadastrar('ana');
      const bia = await painel.cadastrar('bia');
      responderCriacao('pre-1', 'pre-2');
      await assinar(ana, { planoId: plano.id });
      await request(app.getHttpServer())
        .put(`/api/admin/planos/${plano.id}`)
        .set('Authorization', `Bearer ${admin}`)
        .send({ nome: 'Pro', valorMensal: 12900 })
        .expect(200);

      await assinar(bia, { planoId: plano.id });
      await request(app.getHttpServer())
        .patch(`/api/admin/planos/${plano.id}/ativo`)
        .set('Authorization', `Bearer ${admin}`)
        .send({ ativo: false })
        .expect(200);

      expect(await assinaturaDa('lanche-ana')).toMatchObject({
        valorMensal: 9900,
        situacao: 'aguardando_autorizacao',
      });
      expect((await assinaturaDa('lanche-bia')).valorMensal).toBe(12900);
    });

    it('RNF14: assinar muda só a assinatura da loja do token', async () => {
      const ana = await painel.cadastrar('ana');
      await painel.cadastrar('bia');
      responderCriacao('pre-1');

      await assinar(ana, { planoId: plano.id, tenantId: 'x' });

      expect((await assinaturaDa('lanche-bia')).idMercadoPago).toBeNull();
    });
  });

  describe('POST /api/webhooks/assinaturas/mercado-pago e job notificacao-assinatura', () => {
    const notificar = (tipo: string, id: string, segredo = SEGREDO) => {
      const ts = '1700000000';
      const v1 = createHmac('sha256', segredo)
        .update(`id:${id};request-id:req-1;ts:${ts};`)
        .digest('hex');
      return request(app.getHttpServer())
        .post(`${WEBHOOK}?data.id=${id}&type=${tipo}`)
        .set('x-signature', `ts=${ts},v1=${v1}`)
        .set('x-request-id', 'req-1')
        .send({ data: { id }, type: tipo });
    };

    async function assinada(slug: string, idMercadoPago: string) {
      const token = await painel.cadastrar(slug);
      responderCriacao(idMercadoPago);
      await assinar(token, { planoId: plano.id });
      return assinaturaDa(`lanche-${slug}`);
    }

    it('RNF08: assinatura inválida ou ausente, 401 ASSINATURA_WEBHOOK_INVALIDA antes de ler o banco', async () => {
      const ler = jest.spyOn(assinaturas, 'findOne');

      erroDa(
        await notificar('subscription_preapproval', 'pre-1', 'outro-segredo'),
        401,
        'ASSINATURA_WEBHOOK_INVALIDA',
      );
      erroDa(
        await request(app.getHttpServer())
          .post(`${WEBHOOK}?data.id=pre-1&type=subscription_preapproval`)
          .send({}),
        401,
        'ASSINATURA_WEBHOOK_INVALIDA',
      );
      expect(ler).not.toHaveBeenCalled();
      ler.mockRestore();
    });

    it('notificação de outro tipo: 200 sem fazer nada', async () => {
      const resposta = await notificar('payment', '123');

      expect(resposta.status).toBe(200);
      expect(confirmacaoWebhookSchema.parse(resposta.body)).toEqual({
        recebido: true,
      });
    });

    it('aceite do RF32: autorizada grava situação e próxima cobrança sem mexer no vencimento; duas cobranças em meses seguidos avançam o vencimento', async () => {
      const antes = await assinada('ana', 'pre-1');
      const fim = antes.fimTeste.toISOString();
      const mes2 = new Date(
        antes.fimTeste.getTime() + 31 * DIA_MS,
      ).toISOString();
      const mes3 = new Date(
        antes.fimTeste.getTime() + 62 * DIA_MS,
      ).toISOString();
      responderAssinatura('pre-1', 'authorized', fim);

      expect(
        (await notificar('subscription_preapproval', 'pre-1')).status,
      ).toBe(200);
      await esperar(
        async () =>
          (await assinaturaDa('lanche-ana')).situacao === 'autorizada',
      );
      expect(await assinaturaDa('lanche-ana')).toMatchObject({
        proximaCobrancaEm: antes.fimTeste,
        vencimentoEm: antes.fimTeste,
      });

      responderCobranca('7001', 'pre-1', fim);
      responderAssinatura('pre-1', 'authorized', mes2);
      await notificar('subscription_authorized_payment', '7001');
      await esperar(
        async () =>
          (await assinaturaDa('lanche-ana')).vencimentoEm?.toISOString() ===
          mes2,
      );

      responderCobranca('7002', 'pre-1', mes2);
      responderAssinatura('pre-1', 'authorized', mes3);
      await notificar('subscription_authorized_payment', '7002');
      await esperar(
        async () =>
          (await assinaturaDa('lanche-ana')).vencimentoEm?.toISOString() ===
          mes3,
      );
      expect(await cobrancas.countDocuments()).toBe(2);
      expect(
        (await assinaturaDa('lanche-ana')).proximaCobrancaEm?.toISOString(),
      ).toBe(mes3);
    });

    it('aceite do RF33: a cobrança aprovada reativa na hora a loja bloqueada por falta de pagamento; a bloqueada pelo Super Admin avança o vencimento e continua bloqueada (E6-1 (a))', async () => {
      const passado = new Date(Date.now() - 10 * DIA_MS);
      const futuro = new Date(Date.now() + 20 * DIA_MS);
      await assinada('b48-ana', 'pre-a');
      await assinada('b48-bia', 'pre-b');
      await assinaturas.updateMany(
        {},
        { fimTeste: passado, vencimentoEm: passado },
      );
      await lojas.updateOne(
        { slug: 'lanche-b48-ana' },
        { situacao: 'bloqueada' },
      );
      await lojas.updateOne(
        { slug: 'lanche-b48-bia' },
        { situacao: 'bloqueada', bloqueadaPeloSuperAdmin: true },
      );
      for (const [cobranca, id] of [
        ['8001', 'pre-a'],
        ['8002', 'pre-b'],
      ]) {
        responderCobranca(cobranca, id, passado.toISOString());
        responderAssinatura(id, 'authorized', futuro.toISOString());
      }

      await processar.executar({ tipo: 'cobranca', idExterno: '8001' });
      await processar.executar({ tipo: 'cobranca', idExterno: '8002' });

      const situacaoDe = async (slug: string) =>
        (await lojas.findOne({ slug }).lean())?.situacao;
      expect(await situacaoDe('lanche-b48-ana')).toBe('ativa');
      expect(await situacaoDe('lanche-b48-bia')).toBe('bloqueada');
      expect((await assinaturaDa('lanche-b48-bia')).vencimentoEm).toEqual(
        futuro,
      );
    });

    it('RNF10: a mesma cobrança 3 vezes e em paralelo grava uma linha e o mesmo vencimento', async () => {
      const antes = await assinada('ana', 'pre-1');
      const mes2 = new Date(
        antes.fimTeste.getTime() + 31 * DIA_MS,
      ).toISOString();
      responderCobranca('7001', 'pre-1', antes.fimTeste.toISOString());
      responderAssinatura('pre-1', 'authorized', mes2);
      const job = { tipo: 'cobranca', idExterno: '7001' } as const;

      await processar.executar(job);
      await Promise.all([processar.executar(job), processar.executar(job)]);

      expect(await cobrancas.countDocuments()).toBe(1);
      expect(
        (await assinaturaDa('lanche-ana')).vencimentoEm?.toISOString(),
      ).toBe(mes2);
    });

    it('RNF10: job repetido depois de falhar entre gravar a cobrança e o vencimento termina com o vencimento avançado', async () => {
      const antes = await assinada('ana', 'pre-1');
      const mes2 = new Date(
        antes.fimTeste.getTime() + 31 * DIA_MS,
      ).toISOString();
      responderCobranca('7001', 'pre-1', antes.fimTeste.toISOString());
      simulado.responder('GET', '/preapproval/pre-1', { status: 503 });
      const job = { tipo: 'cobranca', idExterno: '7001' } as const;

      await expect(processar.executar(job)).rejects.toThrow();
      expect(await cobrancas.countDocuments()).toBe(1);

      responderAssinatura('pre-1', 'authorized', mes2);
      await processar.executar(job);
      expect(
        (await assinaturaDa('lanche-ana')).vencimentoEm?.toISOString(),
      ).toBe(mes2);
    });

    it('recusada não muda nada; cobrança de uma assinatura antiga da mesma loja não muda a atual', async () => {
      const token = await painel.cadastrar('ana');
      responderCriacao('pre-1', 'pre-2');
      await assinar(token, { planoId: plano.id });
      simulado.responder('PUT', '/preapproval/pre-1', {
        status: 200,
        corpo: {},
      });
      await assinar(token, { planoId: plano.id });
      const antes = await assinaturaDa('lanche-ana');
      responderCobranca('7001', 'pre-1', antes.fimTeste.toISOString());
      responderCobranca(
        '7002',
        'pre-2',
        antes.fimTeste.toISOString(),
        'rejected',
      );
      responderAssinatura('pre-1', 'cancelled', null);

      await processar.executar({ tipo: 'cobranca', idExterno: '7001' });
      await processar.executar({ tipo: 'cobranca', idExterno: '7002' });
      await processar.executar({ tipo: 'assinatura', idExterno: 'pre-1' });

      expect(await cobrancas.countDocuments()).toBe(0);
      expect(await assinaturaDa('lanche-ana')).toMatchObject({
        idMercadoPago: 'pre-2',
        situacao: 'aguardando_autorizacao',
        vencimentoEm: antes.vencimentoEm,
      });
    });
  });
});

/** Espera o consumidor da fila processar o job (até ~5 s). */
async function esperar(condicao: () => Promise<boolean>): Promise<void> {
  for (let i = 0; i < 100; i += 1) {
    if (await condicao()) return;
    await new Promise((resolver) => setTimeout(resolver, 50));
  }
  throw new Error('O job não foi processado a tempo.');
}
