import type { INestApplication } from '@nestjs/common';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  bairrosAtendidosSchema,
  consultaCepSchema,
  zonaEntregaSchema,
  type ConsultaCep,
  type ZonaEntrega,
} from '../../../../../../src/contratos';
import { CONEXAO_REDIS } from '../../../../../../src/compartilhado/filas/conexao-redis';
import { MODELO_ZONAS_ENTREGA } from '../../../../../../src/modulos/entregas/infraestrutura/saida/zonas-entrega.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { clientePainel, erroDa } from '../../../../../apoio/painel-http-teste';
import { subirViaCepSimulado } from '../../../../../apoio/viacep-simulado';

const CEP_CENTRO = '11010000';
const CEP_UNICO = '11900000';
const CENTRO = {
  cep: '11010-000',
  logradouro: 'Rua XV de Novembro',
  complemento: '',
  bairro: 'Centro',
  localidade: 'Santos',
  uf: 'SP',
  ibge: '3548500',
};

describe('rotas públicas de entrega (aplicação inteira, MongoDB e Redis de teste, ViaCEP simulado)', () => {
  let viacep: Awaited<ReturnType<typeof subirViaCepSimulado>>;
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let redis: Redis;
  let ana: string;
  let beto: string;

  async function criarZona(
    token: string,
    corpo: { cidade: string; bairro: string; taxa: number },
  ): Promise<ZonaEntrega> {
    const resposta = await painel.chamar('post', '', token, corpo);
    expect(resposta.status).toBe(201);
    return zonaEntregaSchema.parse(resposta.body);
  }

  async function consultar(
    slug: string,
    cep: string,
    servidor = app,
  ): Promise<ConsultaCep> {
    const resposta = await request(servidor.getHttpServer()).get(
      `/api/publico/lojas/${slug}/entrega/cep/${cep}`,
    );
    expect(resposta.status).toBe(200);
    return consultaCepSchema.parse(resposta.body);
  }

  async function limparCache(): Promise<void> {
    const chaves = await redis.keys('viacep:*');
    if (chaves.length > 0) await redis.del(...chaves);
  }

  beforeAll(async () => {
    viacep = await subirViaCepSimulado();
    app = await subirAplicacao({ viacepUrl: viacep.url });
    painel = clientePainel(app, '/api/painel/zonas-entrega');
    redis = app.get<Redis>(CONEXAO_REDIS);
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_ZONAS_ENTREGA);
    await limparCache();
    viacep.limpar();
    viacep.responder(CEP_CENTRO, { corpo: CENTRO });
    ana = await painel.cadastrar('ana');
    beto = await painel.cadastrar('beto');
  });

  afterAll(async () => {
    await limparCache();
    await app.close();
    await viacep.fechar();
  });

  describe('GET /api/publico/lojas/:slug/entrega/bairros', () => {
    function listar(slug: string) {
      return request(app.getHttpServer()).get(
        `/api/publico/lojas/${slug}/entrega/bairros`,
      );
    }

    it('200 com só os bairros da loja do slug, com a taxa, por cidade e bairro (RF11)', async () => {
      const gonzaga = await criarZona(ana, {
        cidade: 'Santos',
        bairro: 'Gonzaga',
        taxa: 700,
      });
      const boqueirao = await criarZona(ana, {
        cidade: 'Santos',
        bairro: 'Boqueirão',
        taxa: 0,
      });
      await criarZona(beto, { cidade: 'Santos', bairro: 'Centro', taxa: 500 });

      const resposta = await listar('lanche-ana');

      expect(resposta.status).toBe(200);
      expect(bairrosAtendidosSchema.parse(resposta.body)).toEqual({
        bairros: [boqueirao, gonzaga],
      });
    });

    it('loja sem zona: 200 com lista vazia', async () => {
      const resposta = await listar('lanche-ana');

      expect(resposta.status).toBe(200);
      expect(resposta.body).toEqual({ bairros: [] });
    });

    it('slug sem loja: 404 LOJA_NAO_ENCONTRADA', async () => {
      erroDa(await listar('lanche-ninguem'), 404, 'LOJA_NAO_ENCONTRADA');
    });

    it('slug fora do formato: 400 VALIDACAO', async () => {
      erroDa(await listar('A'), 400, 'VALIDACAO');
    });
  });

  describe('GET /api/publico/lojas/:slug/entrega/cep/:cep', () => {
    it('bairro do CEP é zona da loja: atendido com a taxa cadastrada (RF11)', async () => {
      const centro = await criarZona(ana, {
        cidade: 'SANTOS',
        bairro: ' centro ',
        taxa: 450,
      });

      expect(await consultar('lanche-ana', CEP_CENTRO)).toEqual({
        situacao: 'atendido',
        endereco: {
          cep: CEP_CENTRO,
          logradouro: 'Rua XV de Novembro',
          bairro: 'Centro',
          cidade: 'Santos',
          uf: 'SP',
        },
        zona: centro,
      });
      expect(viacep.recebidas).toEqual([`/ws/${CEP_CENTRO}/json/`]);
    });

    it('bairro só em zona de outra loja: nao_atendido (RF20, RNF01)', async () => {
      await criarZona(beto, { cidade: 'Santos', bairro: 'Centro', taxa: 450 });

      expect(await consultar('lanche-ana', CEP_CENTRO)).toEqual({
        situacao: 'nao_atendido',
      });
    });

    it('loja sem nenhuma zona: nao_atendido (RF20)', async () => {
      expect(await consultar('lanche-ana', CEP_CENTRO)).toEqual({
        situacao: 'nao_atendido',
      });
    });

    it.each([
      ['CEP sem bairro', { corpo: { ...CENTRO, bairro: '', logradouro: '' } }],
      ['erro: true', { corpo: { erro: true } }],
      ['erro: "true"', { corpo: { erro: 'true' } }],
      ['resposta 500', { status: 500, corpo: { mensagem: 'falhou' } }],
      ['UF fora de ufSchema', { corpo: { ...CENTRO, uf: 'XX' } }],
    ])('%s: escolher_bairro (RF16, RNF16)', async (_caso, resposta) => {
      await criarZona(ana, { cidade: 'Santos', bairro: 'Centro', taxa: 450 });
      viacep.responder(CEP_UNICO, resposta);

      expect(await consultar('lanche-ana', CEP_UNICO)).toEqual({
        situacao: 'escolher_bairro',
      });
    });

    it('ViaCEP que responde depois de 2 s: escolher_bairro, sem esperar a resposta', async () => {
      viacep.responder(CEP_UNICO, { corpo: CENTRO, esperaMs: 3000 });
      const inicio = Date.now();

      expect(await consultar('lanche-ana', CEP_UNICO)).toEqual({
        situacao: 'escolher_bairro',
      });
      expect(Date.now() - inicio).toBeLessThan(2900);
    });

    it('cache: a segunda consulta do mesmo CEP não chega ao ViaCEP, nem por outra loja (RNF16)', async () => {
      await consultar('lanche-ana', CEP_CENTRO);
      await consultar('lanche-ana', CEP_CENTRO);
      await consultar('lanche-beto', CEP_CENTRO);

      expect(viacep.recebidas).toHaveLength(1);
    });

    it('CEP não encontrado também fica em cache', async () => {
      viacep.responder(CEP_UNICO, { corpo: { erro: true } });

      await consultar('lanche-ana', CEP_UNICO);
      await consultar('lanche-ana', CEP_UNICO);

      expect(viacep.recebidas).toHaveLength(1);
    });

    it('falha não é guardada: depois da 500, a consulta seguinte volta ao ViaCEP e resolve', async () => {
      const centro = await criarZona(ana, {
        cidade: 'Santos',
        bairro: 'Centro',
        taxa: 450,
      });
      viacep.responder(CEP_CENTRO, { status: 500, corpo: {} });
      expect(await consultar('lanche-ana', CEP_CENTRO)).toEqual({
        situacao: 'escolher_bairro',
      });

      viacep.responder(CEP_CENTRO, { corpo: CENTRO });
      expect(await consultar('lanche-ana', CEP_CENTRO)).toEqual(
        expect.objectContaining({ situacao: 'atendido', zona: centro }),
      );
      expect(viacep.recebidas).toHaveLength(2);
    });

    it('o cache dura 30 dias', async () => {
      await consultar('lanche-ana', CEP_CENTRO);

      expect(await redis.ttl(`viacep:${CEP_CENTRO}`)).toBe(30 * 24 * 60 * 60);
    });

    it('alterar a taxa da zona muda a resposta seguinte do mesmo CEP já em cache (RF11)', async () => {
      const centro = await criarZona(ana, {
        cidade: 'Santos',
        bairro: 'Centro',
        taxa: 450,
      });
      await consultar('lanche-ana', CEP_CENTRO);
      const alterada = await painel.chamar('put', `/${centro.id}`, ana, {
        cidade: 'Santos',
        bairro: 'Centro',
        taxa: 990,
      });
      expect(alterada.status).toBe(200);

      expect(await consultar('lanche-ana', CEP_CENTRO)).toEqual(
        expect.objectContaining({ zona: { ...centro, taxa: 990 } }),
      );
      expect(viacep.recebidas).toHaveLength(1);
    });

    it('slug sem loja: 404 LOJA_NAO_ENCONTRADA, sem consultar o ViaCEP', async () => {
      erroDa(
        await request(app.getHttpServer()).get(
          `/api/publico/lojas/lanche-ninguem/entrega/cep/${CEP_CENTRO}`,
        ),
        404,
        'LOJA_NAO_ENCONTRADA',
      );
      expect(viacep.recebidas).toEqual([]);
    });

    it.each(['1101000', '11010-000', 'abcdefgh'])(
      'CEP %p fora do formato: 400 VALIDACAO com o campo cep',
      async (cep) => {
        const erro = erroDa(
          await request(app.getHttpServer()).get(
            `/api/publico/lojas/lanche-ana/entrega/cep/${cep}`,
          ),
          400,
          'VALIDACAO',
        );
        expect(erro.detalhes.map(({ campo }) => campo)).toEqual(['cep']);
      },
    );

    it('Redis indisponível: a consulta continua respondendo, pelo ViaCEP (RNF16)', async () => {
      const semRedis = await subirAplicacao({
        viacepUrl: viacep.url,
        redisUrl: 'redis://127.0.0.1:1',
      });
      try {
        const centro = await criarZona(ana, {
          cidade: 'Santos',
          bairro: 'Centro',
          taxa: 450,
        });

        expect(await consultar('lanche-ana', CEP_CENTRO, semRedis)).toEqual(
          expect.objectContaining({ situacao: 'atendido', zona: centro }),
        );
      } finally {
        await semRedis.close();
      }
    });
  });
});
