import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';

import { respostaErroSchema } from '../../../../src/contratos';
import { SessoesAtivasMemoria } from '../../../apoio/sessoes-ativas.memoria';
import {
  AGORA_SEGUNDOS,
  assinarToken,
  subirAplicacaoAcesso,
} from '../../../apoio/controlador-acesso-teste';

const TENANT = '65a1b2c3d4e5f60718293a4b';
const SID_LOJISTA = '0000000000000000000000c1';
const SID_SUPER_ADMIN = '0000000000000000000000c2';
const LOJISTA = {
  sub: '0000000000000000000000aa',
  papel: 'lojista',
  tenantId: TENANT,
  sid: SID_LOJISTA,
};
const SUPER_ADMIN = {
  sub: '0000000000000000000000bb',
  papel: 'super_admin',
  sid: SID_SUPER_ADMIN,
};

describe('guardas de acesso (HTTP, com o controlador de teste)', () => {
  let app: INestApplication<App>;
  const sessoes = new SessoesAtivasMemoria();

  beforeAll(async () => {
    app = await subirAplicacaoAcesso(undefined, sessoes);
  });

  beforeEach(() => {
    sessoes.ativar(SID_LOJISTA, LOJISTA.sub);
    sessoes.ativar(SID_SUPER_ADMIN, SUPER_ADMIN.sub);
  });

  afterAll(async () => {
    await app.close();
  });

  const chamar = (caminho: string, autorizacao?: string) => {
    const requisicao = request(app.getHttpServer()).get(caminho);
    return autorizacao === undefined
      ? requisicao
      : requisicao.set('Authorization', autorizacao);
  };
  const painel = (autorizacao?: string) =>
    chamar('/api/painel/teste-acesso', autorizacao);
  const admin = (autorizacao?: string) =>
    chamar('/api/admin/teste-acesso', autorizacao);

  describe('rota de lojista', () => {
    it('deixa passar o token válido e entrega o tenant e a sessão do token', async () => {
      const resposta = await painel(`Bearer ${assinarToken(LOJISTA)}`);

      expect(resposta.status).toBe(200);
      expect(resposta.body).toEqual({ tenantId: TENANT, sessao: LOJISTA });
    });

    it('na requisição seguinte ao encerramento da sessão, mesmo com o token ainda válido', async () => {
      const token = `Bearer ${assinarToken(LOJISTA)}`;
      expect((await painel(token)).status).toBe(200);

      sessoes.encerrar(SID_LOJISTA);

      const resposta = await painel(token);
      expect(resposta.status).toBe(401);
      expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
        'NAO_AUTENTICADO',
      );
    });

    it('vale até o último segundo da validade', async () => {
      const token = assinarToken(LOJISTA, { iat: AGORA_SEGUNDOS - 899 });

      expect((await painel(`Bearer ${token}`)).status).toBe(200);
    });

    it.each([
      ['sem cabeçalho Authorization', undefined],
      ['com esquema que não é Bearer', `Basic ${assinarToken(LOJISTA)}`],
      ['com Bearer sem token', 'Bearer '],
      ['com token malformado', 'Bearer nao-e-um-jwt'],
      [
        'com assinatura inválida',
        `Bearer ${assinarToken(LOJISTA, { segredo: 'outro-segredo-com-32-caracteres!!' })}`,
      ],
      [
        'com token expirado',
        `Bearer ${assinarToken(LOJISTA, { iat: AGORA_SEGUNDOS - 900 })}`,
      ],
      [
        'com conteúdo fora do conteudoTokenAcessoSchema',
        `Bearer ${assinarToken({ sub: LOJISTA.sub, papel: 'lojista' })}`,
      ],
      [
        'com token sem sid (anterior à rc.3)',
        `Bearer ${assinarToken({ sub: LOJISTA.sub, papel: 'lojista', tenantId: TENANT })}`,
      ],
      [
        'com sid de sessão que não existe',
        `Bearer ${assinarToken({ ...LOJISTA, sid: '0000000000000000000000ff' })}`,
      ],
      [
        'com sid de sessão de outro usuário',
        `Bearer ${assinarToken({ ...LOJISTA, sub: '0000000000000000000000dd' })}`,
      ],
    ])('responde 401 NAO_AUTENTICADO %s', async (_caso, autorizacao) => {
      const resposta = await painel(autorizacao);

      expect(resposta.status).toBe(401);
      expect(respostaErroSchema.parse(resposta.body)).toEqual({
        codigo: 'NAO_AUTENTICADO',
        mensagem: 'Entre de novo para continuar.',
        detalhes: [],
      });
    });

    it('responde 403 ACESSO_NEGADO ao token válido do Super Admin', async () => {
      const resposta = await painel(`Bearer ${assinarToken(SUPER_ADMIN)}`);

      expect(resposta.status).toBe(403);
      expect(respostaErroSchema.parse(resposta.body)).toEqual({
        codigo: 'ACESSO_NEGADO',
        mensagem: 'Você não tem permissão para fazer isso.',
        detalhes: [],
      });
    });
  });

  describe('rota de Super Admin', () => {
    it('deixa passar o token do Super Admin', async () => {
      const resposta = await admin(`Bearer ${assinarToken(SUPER_ADMIN)}`);

      expect(resposta.status).toBe(200);
      expect(resposta.body).toEqual({ sessao: SUPER_ADMIN });
    });

    it('responde 403 ACESSO_NEGADO ao token do lojista', async () => {
      const resposta = await admin(`Bearer ${assinarToken(LOJISTA)}`);

      expect(resposta.status).toBe(403);
      expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
        'ACESSO_NEGADO',
      );
    });

    it('responde 401 NAO_AUTENTICADO sem token', async () => {
      expect((await admin()).status).toBe(401);
    });
  });

  it('a rota pública não exige token', async () => {
    const resposta = await chamar('/api/publico/teste-acesso');

    expect(resposta.status).toBe(200);
    expect(resposta.body).toEqual({ publica: true });
  });
});
