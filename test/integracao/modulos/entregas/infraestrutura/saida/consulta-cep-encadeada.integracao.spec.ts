import type { INestApplication } from '@nestjs/common';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types';

import { CONEXAO_REDIS } from '../../../../../../src/compartilhado/filas/conexao-redis';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { clientePainel } from '../../../../../apoio/painel-http-teste';
import {
  formaCep404,
  subirServicoCepSimulado,
  subirViaCepSimulado,
} from '../../../../../apoio/viacep-simulado';

const CEP = '11010000';
const OUTRO_CEP = '11020000';
const VIACEP = {
  cep: '11010-000',
  logradouro: 'Rua XV de Novembro',
  bairro: 'Centro',
  localidade: 'Santos',
  uf: 'SP',
};
const BRASILAPI = {
  cep: CEP,
  street: 'Rua XV de Novembro',
  neighborhood: 'Centro',
  city: 'Santos',
  state: 'SP',
};
const ENDERECO = {
  cep: CEP,
  logradouro: 'Rua XV de Novembro',
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
};
const FORA = { status: 503, corpo: {} };

describe('cadeia de CEP: ViaCEP, BrasilAPI e OpenCEP (RNF16; aplicação inteira, Redis de teste, três servidores simulados)', () => {
  let viacep: Awaited<ReturnType<typeof subirViaCepSimulado>>;
  let brasilapi: Awaited<ReturnType<typeof subirServicoCepSimulado>>;
  let opencep: Awaited<ReturnType<typeof subirServicoCepSimulado>>;
  let app: INestApplication<App>;
  let redis: Redis;
  let token: string;

  const publica = async (cep: string) => {
    const resposta = await request(app.getHttpServer()).get(
      `/api/publico/lojas/lanche-ana/entrega/cep/${cep}`,
    );
    expect(resposta.status).toBe(200);
    return resposta.body as unknown;
  };

  const painel = async (cep: string) => {
    const resposta = await request(app.getHttpServer())
      .get(`/api/painel/loja/cep/${cep}`)
      .set('Authorization', `Bearer ${token}`);
    expect(resposta.status).toBe(200);
    return resposta.body as unknown;
  };

  const chamadas = () => ({
    viacep: viacep.recebidas.length,
    brasilapi: brasilapi.recebidas.length,
    opencep: opencep.recebidas.length,
  });

  async function limparCache(): Promise<void> {
    const chaves = await redis.keys('cep:*');
    if (chaves.length > 0) await redis.del(...chaves);
  }

  beforeAll(async () => {
    viacep = await subirViaCepSimulado();
    brasilapi = await subirServicoCepSimulado(formaCep404('/api/cep/v1'));
    opencep = await subirServicoCepSimulado(formaCep404('/v1'));
    app = await subirAplicacao({
      viacepUrl: viacep.url,
      brasilapiUrl: brasilapi.url,
      opencepUrl: opencep.url,
    });
    redis = app.get<Redis>(CONEXAO_REDIS);
    const cliente = clientePainel(app);
    await cliente.limpar();
    token = await cliente.cadastrar('ana');
  });

  beforeEach(async () => {
    await limparCache();
    for (const servico of [viacep, brasilapi, opencep]) servico.limpar();
    viacep.responder(CEP, { corpo: VIACEP });
    brasilapi.responder(CEP, { corpo: BRASILAPI });
    opencep.responder(CEP, { corpo: VIACEP });
  });

  afterAll(async () => {
    await limparCache();
    await app.close();
    await Promise.all([viacep.fechar(), brasilapi.fechar(), opencep.fechar()]);
  });

  it('ViaCEP responde: os outros não são chamados', async () => {
    expect(await publica(CEP)).toEqual({ situacao: 'nao_atendido' });
    expect(chamadas()).toEqual({ viacep: 1, brasilapi: 0, opencep: 0 });
  });

  it('ViaCEP fora: a BrasilAPI responde, no caminho /api/cep/v1/<cep>', async () => {
    viacep.responder(CEP, FORA);

    expect(await painel(CEP)).toEqual({
      situacao: 'encontrado',
      endereco: ENDERECO,
    });
    expect(brasilapi.recebidas).toEqual([`/api/cep/v1/${CEP}`]);
    expect(opencep.recebidas).toEqual([]);
  });

  it('ViaCEP e BrasilAPI fora: a OpenCEP responde, no caminho /v1/<cep>', async () => {
    viacep.responder(CEP, FORA);
    brasilapi.responder(CEP, { status: 429, corpo: {} });

    expect(await painel(CEP)).toEqual({
      situacao: 'encontrado',
      endereco: ENDERECO,
    });
    expect(opencep.recebidas).toEqual([`/v1/${CEP}`]);
  });

  it('ViaCEP "não encontrado": resposta final, nenhum outro é chamado', async () => {
    expect(await painel(OUTRO_CEP)).toEqual({ situacao: 'nao_encontrado' });
    expect(chamadas()).toEqual({ viacep: 1, brasilapi: 0, opencep: 0 });
  });

  it('BrasilAPI 404 (service_error) com o ViaCEP fora: a OpenCEP decide, e o 404 dela é final', async () => {
    viacep.responder(OUTRO_CEP, FORA);

    expect(await painel(OUTRO_CEP)).toEqual({ situacao: 'nao_encontrado' });
    expect(chamadas()).toEqual({ viacep: 1, brasilapi: 1, opencep: 1 });
  });

  it('os três fora: escolher_bairro no público e indisponivel no painel', async () => {
    for (const servico of [viacep, brasilapi, opencep]) {
      servico.responder(CEP, FORA);
    }

    expect(await publica(CEP)).toEqual({ situacao: 'escolher_bairro' });
    expect(await painel(CEP)).toEqual({ situacao: 'indisponivel' });
    expect(await redis.exists(`cep:${CEP}`)).toBe(0);
  });

  it('cache: a segunda consulta não chega a serviço nenhum, e a chave guarda o resultado convertido por 30 dias', async () => {
    viacep.responder(CEP, FORA);

    await painel(CEP);
    await painel(CEP);
    await publica(CEP);

    expect(chamadas()).toEqual({ viacep: 1, brasilapi: 1, opencep: 0 });
    expect(await redis.ttl(`cep:${CEP}`)).toBe(30 * 24 * 60 * 60);
    expect(JSON.parse((await redis.get(`cep:${CEP}`)) ?? 'null')).toEqual({
      situacao: 'com_bairro',
      endereco: ENDERECO,
    });
  });
});
