import { createHash } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import { respostaErroSchema } from '../../../../src/contratos';
import { lerConfiguracao } from '../../../../src/compartilhado/configuracao/configuracao';
import {
  MODELO_SESSOES,
  type DocumentoSessao,
} from '../../../../src/modulos/autenticacao/infraestrutura/saida/sessoes.esquema';
import {
  MODELO_TOKENS_REDEFINICAO,
  type DocumentoTokenRedefinicao,
} from '../../../../src/modulos/autenticacao/infraestrutura/saida/tokens-redefinicao-senha.esquema';
import { MODELO_USUARIOS } from '../../../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import { MODELO_LOJAS } from '../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { subirAplicacao } from '../../../apoio/aplicacao-teste';
import {
  apagarEmailsPara,
  emailsPara,
  esperarEmailPara,
} from '../../../apoio/mailpit';
import { RelogioFixo } from '../../../apoio/relogio.fixo';

const UMA_HORA = 3_600_000;
const EMAIL = 'recuperacao-ana@exemplo.com';
const SENHA_ANTIGA = 'senha-forte-123';
const SENHA_NOVA = 'senha-nova-456';

describe('recuperação e redefinição de senha (aplicação inteira, MongoDB, Redis e Mailpit de teste)', () => {
  let app: INestApplication<App>;
  let relogio: RelogioFixo;
  let tokens: Model<DocumentoTokenRedefinicao>;
  let sessoes: Model<DocumentoSessao>;
  const { urlFrontend } = lerConfiguracao(process.env);

  beforeAll(async () => {
    relogio = new RelogioFixo(new Date());
    app = await subirAplicacao({}, relogio);
    tokens = app.get(getModelToken(MODELO_TOKENS_REDEFINICAO), {
      strict: false,
    });
    sessoes = app.get(getModelToken(MODELO_SESSOES), { strict: false });
  });

  beforeEach(async () => {
    for (const nome of [
      MODELO_LOJAS,
      MODELO_USUARIOS,
      MODELO_SESSOES,
      MODELO_TOKENS_REDEFINICAO,
    ]) {
      const modelo = app.get<Model<unknown>>(getModelToken(nome), {
        strict: false,
      });
      await modelo.init();
      await modelo.deleteMany({});
    }
    await apagarEmailsPara(EMAIL);
    await request(app.getHttpServer()).post('/api/autenticacao/cadastro').send({
      nome: 'Ana Silva',
      email: EMAIL,
      senha: SENHA_ANTIGA,
      nomeLoja: 'Lanche da Ana',
      slug: 'lanche-da-ana',
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const solicitar = (email: string) =>
    request(app.getHttpServer())
      .post('/api/autenticacao/recuperacao-senha')
      .send({ email });
  const redefinir = (token: string) =>
    request(app.getHttpServer())
      .post('/api/autenticacao/redefinicao-senha')
      .send({ token, novaSenha: SENHA_NOVA });
  const entrar = (senha: string) =>
    request(app.getHttpServer())
      .post('/api/autenticacao/entrar')
      .send({ email: EMAIL, senha });

  /** Pede a recuperação e devolve o token do link que chegou ao Mailpit. */
  async function tokenDoEmail(): Promise<string> {
    expect((await solicitar(EMAIL)).status).toBe(204);
    const email = await esperarEmailPara(EMAIL);
    const prefixo = `${urlFrontend}/painel/redefinir-senha?token=`;
    const link = email.texto
      .split(/\s+/)
      .find((trecho) => trecho.startsWith(prefixo));
    expect(link).toBeDefined();
    return (link as string).slice(prefixo.length);
  }

  function esperarTokenInvalido(resposta: request.Response): void {
    expect(resposta.status).toBe(422);
    expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
      'TOKEN_REDEFINICAO_INVALIDO',
    );
  }

  it('o e-mail chega ao Mailpit pela fila, com o link do front-end; no banco fica só o hash', async () => {
    const token = await tokenDoEmail();

    const [email] = await emailsPara(EMAIL);
    expect(email.assunto).toBe('Redefinição de senha');
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const gravados = await tokens.find().lean();
    expect(gravados).toHaveLength(1);
    expect(gravados[0].tokenHash).toBe(
      createHash('sha256').update(token).digest('hex'),
    );
    expect(JSON.stringify(gravados)).not.toContain(token);
  });

  it('e-mail sem conta: responde 204 e nenhum e-mail é enviado', async () => {
    const ninguem = 'recuperacao-ninguem@exemplo.com';
    await apagarEmailsPara(ninguem);

    expect((await solicitar(ninguem)).status).toBe(204);
    // Um e-mail enviado depois dele mostra que a fila já passou por esse ponto.
    await tokenDoEmail();
    expect(await emailsPara(ninguem)).toEqual([]);
    expect(await tokens.countDocuments()).toBe(1);
  });

  it('o link funciona uma vez: troca a senha, encerra as sessões e não inicia sessão', async () => {
    await entrar(SENHA_ANTIGA);
    expect(await sessoes.countDocuments()).toBe(2);
    const token = await tokenDoEmail();

    const resposta = await redefinir(token);

    expect(resposta.status).toBe(204);
    expect(resposta.headers['set-cookie']).toBeUndefined();
    expect(await sessoes.countDocuments()).toBe(0);
    expect((await entrar(SENHA_NOVA)).status).toBe(200);
    expect((await entrar(SENHA_ANTIGA)).status).toBe(401);
    esperarTokenInvalido(await redefinir(token));
  });

  it('depois de 1 hora responde TOKEN_REDEFINICAO_INVALIDO e a senha continua a antiga', async () => {
    const token = await tokenDoEmail();
    relogio.avancar(UMA_HORA);

    esperarTokenInvalido(await redefinir(token));
    expect((await entrar(SENHA_ANTIGA)).status).toBe(200);
  });

  it('token desconhecido responde TOKEN_REDEFINICAO_INVALIDO', async () => {
    esperarTokenInvalido(await redefinir('token-que-nunca-foi-enviado'));
  });
});
