import { createHash } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  listaLojasAdminSchema,
  lojaAdminSchema,
} from '../../../../../../src/contratos';
import { lerConfiguracao } from '../../../../../../src/compartilhado/configuracao/configuracao';
import { MODELO_ASSINATURAS } from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/assinaturas.esquema';
import {
  MODELO_TOKENS_REDEFINICAO,
  type DocumentoTokenRedefinicao,
} from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/tokens-redefinicao-senha.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  apagarEmailsPara,
  emailsPara,
  esperarEmailPara,
} from '../../../../../apoio/mailpit';
import {
  clientePainel,
  erroDa,
  tokenSuperAdmin,
} from '../../../../../apoio/painel-http-teste';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

const UMA_HORA = 3_600_000;
const EMAIL = 'criada-bia@example.com';
const entrada = {
  nome: 'Bia Souza',
  email: EMAIL,
  nomeLoja: 'Lanche da Bia',
  slug: 'lanche-da-bia',
};

describe('POST /api/admin/lojas (aplicação inteira, MongoDB, Redis e Mailpit de teste; RF14, E6-9 (a))', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let relogio: RelogioFixo;
  let admin: string;
  let tokens: Model<DocumentoTokenRedefinicao>;
  const { urlFrontend } = lerConfiguracao(process.env);

  beforeAll(async () => {
    relogio = new RelogioFixo(new Date());
    app = await subirAplicacao({}, relogio);
    painel = clientePainel(app, '/api/admin/lojas');
    admin = tokenSuperAdmin();
    tokens = app.get(getModelToken(MODELO_TOKENS_REDEFINICAO), {
      strict: false,
    });
  });
  beforeEach(async () => {
    await painel.limpar(MODELO_ASSINATURAS, MODELO_TOKENS_REDEFINICAO);
    await apagarEmailsPara(EMAIL);
  });
  afterAll(async () => {
    await app.close();
  });

  const criar = (corpo: object = entrada) =>
    painel.chamar('post', '', admin, corpo);
  const entrar = (senha: string) =>
    request(app.getHttpServer())
      .post('/api/autenticacao/entrar')
      .send({ email: EMAIL, senha });
  const redefinir = (token: string, novaSenha = 'senha-nova-456') =>
    request(app.getHttpServer())
      .post('/api/autenticacao/redefinicao-senha')
      .send({ token, novaSenha });

  // O e-mail sai pela fila, depois da resposta: o teste que cria uma conta espera o e-mail chegar, senão
  // ele cairia na caixa do teste seguinte (depois do beforeEach) e traria um token já apagado do banco.
  async function tokenDoEmail(): Promise<string> {
    const email = await esperarEmailPara(EMAIL);
    const prefixo = `${urlFrontend}/painel/redefinir-senha?token=`;
    const link = email.texto.split(/\s+/).find((t) => t.startsWith(prefixo));
    expect(link).toBeDefined();
    return (link as string).slice(prefixo.length);
  }

  it('401 NAO_AUTENTICADO sem token e 403 ACESSO_NEGADO com token de lojista', async () => {
    erroDa(
      await painel.chamar('post', '', undefined, entrada),
      401,
      'NAO_AUTENTICADO',
    );
    const lojista = await painel.cadastrar('ana');
    erroDa(
      await painel.chamar('post', '', lojista, entrada),
      403,
      'ACESSO_NEGADO',
    );
  });

  it('responde 201 com a loja em teste, sem assinatura, que aparece no topo da lista, sem senha nem sessão', async () => {
    await painel.cadastrar('ana');

    const resposta = await criar();

    expect(resposta.status).toBe(201);
    expect(resposta.headers['set-cookie']).toBeUndefined();
    const loja = lojaAdminSchema.parse(resposta.body);
    expect(loja).toMatchObject({
      nome: 'Lanche da Bia',
      slug: 'lanche-da-bia',
      situacao: 'teste',
      bloqueadaPeloSuperAdmin: false,
      lojista: { nome: 'Bia Souza', email: EMAIL },
      assinatura: {
        situacao: 'sem_assinatura',
        plano: null,
        proximaCobrancaEm: null,
      },
    });
    expect(
      Date.parse(loja.assinatura.fimTeste) - Date.parse(loja.criadoEm),
    ).toBe(7 * 24 * UMA_HORA);
    expect(JSON.stringify(resposta.body)).not.toMatch(/senha|token/i);
    const lista = await painel.chamar('get', '', admin);
    expect(listaLojasAdminSchema.parse(lista.body).lojas[0].id).toBe(loja.id);
    await esperarEmailPara(EMAIL);
  });

  it('o lojista recebe o e-mail com o link; antes de definir a senha nenhuma entra; depois, entra no painel', async () => {
    await criar();

    const token = await tokenDoEmail();

    const [email] = await emailsPara(EMAIL);
    expect(email.assunto).toBe('Sua conta foi criada');
    expect(email.texto).toContain('Lanche da Bia');
    // Só o token deste e-mail: outras suítes gravam na mesma coleção.
    const tokenHash = createHash('sha256').update(token).digest('hex');
    expect(await tokens.countDocuments({ tokenHash })).toBe(1);
    expect((await entrar('senha-nova-456')).status).toBe(401);
    expect((await entrar(token)).status).toBe(401);
    expect((await redefinir(token)).status).toBe(204);
    expect((await entrar('senha-nova-456')).status).toBe(200);
  });

  it('e-mail já cadastrado: EMAIL_JA_CADASTRADO; slug usado: SLUG_INDISPONIVEL; slug reservado: VALIDACAO', async () => {
    await criar();

    erroDa(
      await criar({ ...entrada, slug: 'outra-loja' }),
      409,
      'EMAIL_JA_CADASTRADO',
    );
    erroDa(
      await criar({ ...entrada, email: 'outra-bia@example.com' }),
      409,
      'SLUG_INDISPONIVEL',
    );
    erroDa(await criar({ ...entrada, slug: 'admin' }), 400, 'VALIDACAO');
    await esperarEmailPara(EMAIL);
  });

  // Por último: o relógio de teste avança 1 hora e o token do Super Admin deixa de valer.
  it('link vencido (1 hora) dá TOKEN_REDEFINICAO_INVALIDO e "Esqueci a senha" manda outro', async () => {
    await criar();
    const token = await tokenDoEmail();
    relogio.avancar(UMA_HORA);

    erroDa(await redefinir(token), 422, 'TOKEN_REDEFINICAO_INVALIDO');
    await apagarEmailsPara(EMAIL);
    await request(app.getHttpServer())
      .post('/api/autenticacao/recuperacao-senha')
      .send({ email: EMAIL })
      .expect(204);
    const novo = await tokenDoEmail();
    expect((await redefinir(novo)).status).toBe(204);
  });
});
