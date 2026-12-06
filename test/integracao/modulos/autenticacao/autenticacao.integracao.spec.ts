import { createHash } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { verify, type JwtPayload } from 'jsonwebtoken';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  conteudoTokenAcessoSchema,
  respostaErroSchema,
  sessaoLojistaSchema,
  sessaoSchema,
  type CadastrarLojistaEntrada,
} from '../../../../src/contratos';
import { lerConfiguracao } from '../../../../src/compartilhado/configuracao/configuracao';
import {
  MODELO_SESSOES,
  type DocumentoSessao,
} from '../../../../src/modulos/autenticacao/infraestrutura/saida/sessoes.esquema';
import { HashSenhaArgon2 } from '../../../../src/modulos/autenticacao/infraestrutura/saida/hash-senha.argon2';
import {
  MODELO_USUARIOS,
  type DocumentoUsuario,
} from '../../../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { subirAplicacao } from '../../../apoio/aplicacao-teste';

const SENHA = 'Senha-forte-123';
const cadastro: CadastrarLojistaEntrada = {
  nome: 'Ana Silva',
  email: 'Ana@Exemplo.com',
  senha: SENHA,
  nomeLoja: 'Lanche da Ana',
  slug: 'lanche-da-ana',
};

function tokenDoCookie(cabecalhos: Record<string, unknown>): string {
  const [cookie] = cabecalhos['set-cookie'] as string[];
  const valor = /^sessao_renovacao=([^;]+);/.exec(cookie)?.[1];
  if (valor === undefined) throw new Error(`cookie inesperado: ${cookie}`);
  return valor;
}

const sha256 = (texto: string) =>
  createHash('sha256').update(texto).digest('hex');

describe('cadastro e login (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let lojas: Model<DocumentoLoja>;
  let usuarios: Model<DocumentoUsuario>;
  let sessoes: Model<DocumentoSessao>;
  const { jwtSegredo } = lerConfiguracao(process.env);

  beforeAll(async () => {
    app = await subirAplicacao();
    lojas = app.get(getModelToken(MODELO_LOJAS), { strict: false });
    usuarios = app.get(getModelToken(MODELO_USUARIOS), { strict: false });
    sessoes = app.get(getModelToken(MODELO_SESSOES), { strict: false });
  });

  beforeEach(async () => {
    for (const modelo of [lojas, usuarios, sessoes] as Model<unknown>[]) {
      await modelo.init();
      await modelo.deleteMany({});
    }
  });

  afterAll(async () => {
    await app.close();
  });

  const cadastrar = (corpo: object) =>
    request(app.getHttpServer()).post('/api/autenticacao/cadastro').send(corpo);
  const entrar = (corpo: object) =>
    request(app.getHttpServer()).post('/api/autenticacao/entrar').send(corpo);

  describe('POST /api/autenticacao/cadastro', () => {
    it('cria a loja em teste e o lojista, e devolve 201 com a sessão e o cookie', async () => {
      const resposta = await cadastrar(cadastro);

      expect(resposta.status).toBe(201);
      const sessao = sessaoLojistaSchema.parse(resposta.body);
      const loja = await lojas.findById(sessao.loja.id).lean();
      expect(loja).toMatchObject({
        nome: 'Lanche da Ana',
        slug: 'lanche-da-ana',
        situacao: 'teste',
      });
      const usuario = await usuarios.findById(sessao.usuario.id).lean();
      expect(usuario).toMatchObject({
        email: 'ana@exemplo.com',
        papel: 'lojista',
      });
      expect(usuario?.tenantId?.toHexString()).toBe(sessao.loja.id);
      expect(usuario?.senhaHash.startsWith('$argon2id$')).toBe(true);
      expect(resposta.headers['set-cookie']).toEqual([
        expect.stringMatching(
          /^sessao_renovacao=[A-Za-z0-9_-]{43}; Max-Age=2592000; Path=\/api\/autenticacao; Expires=[^;]+; HttpOnly; SameSite=Lax$/,
        ),
      ]);
    });

    it('guarda no banco só o SHA-256 do token de renovação', async () => {
      const resposta = await cadastrar(cadastro);
      const token = tokenDoCookie(resposta.headers);

      const gravadas = await sessoes.find().lean();
      expect(gravadas).toHaveLength(1);
      expect(gravadas[0].tokenHash).toBe(sha256(token));
      expect(JSON.stringify(gravadas)).not.toContain(token);
    });

    it('emite o token de acesso com o conteudoTokenAcessoSchema do lojista, válido por 900 s', async () => {
      const sessao = sessaoLojistaSchema.parse(
        (await cadastrar(cadastro)).body,
      );

      const lido = verify(sessao.tokenAcesso, jwtSegredo, {
        algorithms: ['HS256'],
      }) as JwtPayload;
      expect(conteudoTokenAcessoSchema.parse(lido)).toEqual({
        sub: sessao.usuario.id,
        papel: 'lojista',
        tenantId: sessao.loja.id,
        sid: (
          await sessoes.findOne({ usuarioId: sessao.usuario.id }).lean()
        )?._id.toHexString(),
      });
      expect(lido.exp! - lido.iat!).toBe(900);
      expect(sessao.validadeSegundos).toBe(900);
    });

    it('responde 409 SLUG_INDISPONIVEL ao slug já usado', async () => {
      await cadastrar(cadastro);

      const resposta = await cadastrar({
        ...cadastro,
        email: 'outra@exemplo.com',
      });

      expect(resposta.status).toBe(409);
      expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
        'SLUG_INDISPONIVEL',
      );
      expect(await usuarios.countDocuments()).toBe(1);
    });

    it.each(['admin', 'ab', '-lanche', 'Lanche'])(
      'responde 400 VALIDACAO ao slug reservado ou fora do formato: %p',
      async (slug) => {
        const resposta = await cadastrar({ ...cadastro, slug });

        expect(resposta.status).toBe(400);
        expect(respostaErroSchema.parse(resposta.body)).toMatchObject({
          codigo: 'VALIDACAO',
          detalhes: [{ campo: 'slug' }],
        });
        expect(await lojas.countDocuments()).toBe(0);
      },
    );

    it('responde 409 EMAIL_JA_CADASTRADO e não deixa a loja nova sem usuário (transação desfeita)', async () => {
      await cadastrar(cadastro);

      const resposta = await cadastrar({
        ...cadastro,
        email: 'ANA@exemplo.COM',
        slug: 'segunda-loja',
      });

      expect(resposta.status).toBe(409);
      expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
        'EMAIL_JA_CADASTRADO',
      );
      expect(await lojas.exists({ slug: 'segunda-loja' })).toBeNull();
      expect(await lojas.countDocuments()).toBe(1);
      expect(await usuarios.countDocuments()).toBe(1);
      expect(await sessoes.countDocuments()).toBe(1);
    });
  });

  describe('POST /api/autenticacao/entrar', () => {
    it('responde 200 com a sessão do lojista e grava uma sessão nova com o cookie', async () => {
      const cadastrada = sessaoLojistaSchema.parse(
        (await cadastrar(cadastro)).body,
      );

      const resposta = await entrar({ email: 'ana@exemplo.com', senha: SENHA });

      expect(resposta.status).toBe(200);
      const sessao = sessaoSchema.parse(resposta.body);
      expect(sessao).toMatchObject({
        papel: 'lojista',
        usuario: cadastrada.usuario,
        loja: cadastrada.loja,
      });
      const token = tokenDoCookie(resposta.headers);
      expect(await sessoes.exists({ tokenHash: sha256(token) })).not.toBeNull();
      expect(await sessoes.countDocuments()).toBe(2);
    });

    it('responde o mesmo 401 CREDENCIAIS_INVALIDAS a senha errada e a e-mail inexistente', async () => {
      await cadastrar(cadastro);

      const senhaErrada = await entrar({
        email: 'ana@exemplo.com',
        senha: 'senha-errada',
      });
      const emailInexistente = await entrar({
        email: 'ninguem@exemplo.com',
        senha: SENHA,
      });

      expect(senhaErrada.status).toBe(401);
      expect(respostaErroSchema.parse(senhaErrada.body).codigo).toBe(
        'CREDENCIAIS_INVALIDAS',
      );
      expect(emailInexistente.status).toBe(401);
      expect(emailInexistente.body).toEqual(senhaErrada.body);
      expect(await sessoes.countDocuments()).toBe(1);
    });

    it('inicia a sessão do Super Admin, sem loja e sem tenantId no token', async () => {
      await usuarios.create({
        nome: 'Root',
        email: 'root@exemplo.com',
        senhaHash: await new HashSenhaArgon2().gerar(SENHA),
        papel: 'super_admin',
      });

      const resposta = await entrar({
        email: 'root@exemplo.com',
        senha: SENHA,
      });

      expect(resposta.status).toBe(200);
      const sessao = sessaoSchema.parse(resposta.body);
      expect(sessao.papel).toBe('super_admin');
      expect(sessao).not.toHaveProperty('loja');
      const lido = verify(sessao.tokenAcesso, jwtSegredo) as JwtPayload;
      expect(conteudoTokenAcessoSchema.parse(lido)).toEqual({
        sub: sessao.usuario.id,
        papel: 'super_admin',
        sid: (
          await sessoes.findOne({ usuarioId: sessao.usuario.id }).lean()
        )?._id.toHexString(),
      });
    });
  });
});
