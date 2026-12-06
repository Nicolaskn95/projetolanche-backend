import type { INestApplication } from '@nestjs/common';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types';

import { consultaCepPainelSchema } from '../../../../../../src/contratos';
import { CONEXAO_REDIS } from '../../../../../../src/compartilhado/filas/conexao-redis';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { clientePainel, erroDa } from '../../../../../apoio/painel-http-teste';
import { subirViaCepSimulado } from '../../../../../apoio/viacep-simulado';

const CEP_CENTRO = '11010000';
const CEP_SEM_BAIRRO = '11900000';
const CEP_CIDADE = '11700000';
const CEP_LENTO = '11800000';
const CENTRO = {
  cep: '11010-000',
  logradouro: 'Rua XV de Novembro',
  complemento: '',
  bairro: 'Centro',
  localidade: 'Santos',
  uf: 'SP',
};

const CENTRO_ENDERECO = {
  cep: CEP_CENTRO,
  logradouro: 'Rua XV de Novembro',
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
} as const;

describe('GET /api/painel/loja/cep/:cep (item 12; aplicação inteira, Redis de teste, ViaCEP simulado)', () => {
  let viacep: Awaited<ReturnType<typeof subirViaCepSimulado>>;
  let app: INestApplication<App>;
  let redis: Redis;
  let token: string;

  async function consultar(cep: string, autorizacao = token) {
    return request(app.getHttpServer())
      .get(`/api/painel/loja/cep/${cep}`)
      .set('Authorization', `Bearer ${autorizacao}`);
  }

  async function resultado(cep: string) {
    const resposta = await consultar(cep);
    expect(resposta.status).toBe(200);
    return consultaCepPainelSchema.parse(resposta.body);
  }

  async function limparCache(): Promise<void> {
    const chaves = await redis.keys('viacep:*');
    if (chaves.length > 0) await redis.del(...chaves);
  }

  beforeAll(async () => {
    viacep = await subirViaCepSimulado();
    app = await subirAplicacao({ viacepUrl: viacep.url });
    redis = app.get<Redis>(CONEXAO_REDIS);
    const painel = clientePainel(app);
    await painel.limpar();
    token = await painel.cadastrar('ana');
  });

  beforeEach(async () => {
    await limparCache();
    viacep.limpar();
    viacep.responder(CEP_CENTRO, { corpo: CENTRO });
    viacep.responder(CEP_SEM_BAIRRO, { corpo: { ...CENTRO, bairro: '' } });
    viacep.responder(CEP_CIDADE, {
      corpo: { ...CENTRO, logradouro: '', bairro: 'Centro' },
    });
  });

  afterAll(async () => {
    await limparCache();
    await app.close();
    await viacep.fechar();
  });

  it('CEP com bairro: encontrado com o endereço completo', async () => {
    expect(await resultado(CEP_CENTRO)).toEqual({
      situacao: 'encontrado',
      endereco: {
        cep: CEP_CENTRO,
        logradouro: 'Rua XV de Novembro',
        bairro: 'Centro',
        cidade: 'Santos',
        uf: 'SP',
      },
    });
  });

  it('CEP sem bairro: encontrado com bairro null', async () => {
    expect(await resultado(CEP_SEM_BAIRRO)).toEqual({
      situacao: 'encontrado',
      endereco: {
        cep: CEP_SEM_BAIRRO,
        logradouro: 'Rua XV de Novembro',
        bairro: null,
        cidade: 'Santos',
        uf: 'SP',
      },
    });
  });

  it('CEP de cidade: encontrado com logradouro null', async () => {
    expect(await resultado(CEP_CIDADE)).toEqual({
      situacao: 'encontrado',
      endereco: { ...CENTRO_ENDERECO, cep: CEP_CIDADE, logradouro: null },
    });
  });

  it('CEP que o serviço não conhece: nao_encontrado', async () => {
    expect(await resultado('99999999')).toEqual({ situacao: 'nao_encontrado' });
  });

  it('serviço fora do ar: 200 indisponivel', async () => {
    viacep.responder(CEP_CENTRO, { status: 500, corpo: 'falhou' });

    expect(await resultado(CEP_CENTRO)).toEqual({ situacao: 'indisponivel' });
  });

  it('serviço lento (mais de 2 s): 200 indisponivel, sem esperar a resposta', async () => {
    viacep.responder(CEP_LENTO, { corpo: CENTRO, esperaMs: 3000 });
    const inicio = Date.now();

    expect(await resultado(CEP_LENTO)).toEqual({ situacao: 'indisponivel' });
    expect(Date.now() - inicio).toBeLessThan(2900);
  });

  it('segunda consulta do mesmo CEP sai do cache, sem chegar ao serviço', async () => {
    await resultado(CEP_CENTRO);
    await resultado(CEP_CENTRO);

    expect(viacep.recebidas).toEqual([`/ws/${CEP_CENTRO}/json/`]);
  });

  it('CEP fora do formato: 400 VALIDACAO', async () => {
    erroDa(await consultar('1234'), 400, 'VALIDACAO');
  });

  it('sem login: 401', async () => {
    const resposta = await request(app.getHttpServer()).get(
      `/api/painel/loja/cep/${CEP_CENTRO}`,
    );

    expect(resposta.status).toBe(401);
  });
});
