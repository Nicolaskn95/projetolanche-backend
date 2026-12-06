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
} from '../../../../src/contratos';
import { lerConfiguracao } from '../../../../src/compartilhado/configuracao/configuracao';
import {
  MODELO_SESSOES,
  type DocumentoSessao,
} from '../../../../src/modulos/autenticacao/infraestrutura/saida/sessoes.esquema';
import {
  MODELO_USUARIOS,
  type DocumentoUsuario,
} from '../../../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { subirAplicacao } from '../../../apoio/aplicacao-teste';

const UM_DIA = 86_400_000;
const COOKIE_APAGADO =
  /^sessao_renovacao=; Path=\/api\/autenticacao; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax$/;

describe('renovação e saída (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let lojas: Model<DocumentoLoja>;
  let usuarios: Model<DocumentoUsuario>;
  let sessoes: Model<DocumentoSessao>;
  let cookie: string;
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
    const cadastro = await request(app.getHttpServer())
      .post('/api/autenticacao/cadastro')
      .send({
        nome: 'Ana Silva',
        email: 'ana@exemplo.com',
        senha: 'Senha-forte-123',
        nomeLoja: 'Lanche da Ana',
        slug: 'lanche-da-ana',
      });
    cookie = (cadastro.headers['set-cookie'] as unknown as string[])[0].split(
      ';',
    )[0];
  });

  afterAll(async () => {
    await app.close();
  });

  const renovar = (cabecalhoCookie?: string) => {
    const requisicao = request(app.getHttpServer()).post(
      '/api/autenticacao/renovar',
    );
    return cabecalhoCookie === undefined
      ? requisicao
      : requisicao.set('Cookie', cabecalhoCookie);
  };
  const sair = (cabecalhoCookie: string) =>
    request(app.getHttpServer())
      .post('/api/autenticacao/sair')
      .set('Cookie', cabecalhoCookie);

  async function esperarSessaoInvalida(
    cabecalhoCookie?: string,
  ): Promise<void> {
    const resposta = await renovar(cabecalhoCookie);
    expect(resposta.status).toBe(401);
    expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
      'SESSAO_INVALIDA',
    );
    expect(resposta.headers['set-cookie']).toEqual([
      expect.stringMatching(COOKIE_APAGADO),
    ]);
  }

  describe('POST /api/autenticacao/renovar', () => {
    it('responde 200 com token de acesso válido, empurra expiraEm e regrava o mesmo cookie', async () => {
      await sessoes.updateMany(
        {},
        { $set: { expiraEm: new Date(Date.now() + UM_DIA) } },
      );
      const antes = Date.now();

      const resposta = await renovar(cookie);

      expect(resposta.status).toBe(200);
      const sessao = sessaoLojistaSchema.parse(resposta.body);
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
      const [gravada] = await sessoes.find().lean();
      expect(gravada.expiraEm.getTime()).toBeGreaterThanOrEqual(
        antes + 30 * UM_DIA,
      );
      expect(gravada.ultimoUsoEm.getTime()).toBeGreaterThanOrEqual(antes);
      expect(await sessoes.countDocuments()).toBe(1);
      expect(resposta.headers['set-cookie']).toEqual([
        expect.stringMatching(
          new RegExp(`^${cookie}; Max-Age=2592000; Path=/api/autenticacao; `),
        ),
      ]);
    });

    it('usa os dados atuais do usuário e da loja', async () => {
      await usuarios.updateMany({}, { $set: { nome: 'Ana Souza' } });
      await lojas.updateMany({}, { $set: { nome: 'Lanche Novo' } });

      const resposta = await renovar(cookie);

      expect(sessaoSchema.parse(resposta.body)).toMatchObject({
        usuario: { nome: 'Ana Souza' },
        loja: { nome: 'Lanche Novo' },
      });
    });

    it('responde SESSAO_INVALIDA e apaga o cookie sem cookie', async () => {
      await esperarSessaoInvalida();
    });

    it('responde SESSAO_INVALIDA ao cookie desconhecido', async () => {
      await esperarSessaoInvalida('sessao_renovacao=desconhecido');
    });

    it('responde SESSAO_INVALIDA à sessão vencida, mesmo antes de o TTL a apagar', async () => {
      await sessoes.updateMany(
        {},
        { $set: { expiraEm: new Date(Date.now() - 1000) } },
      );

      await esperarSessaoInvalida(cookie);
    });

    it('responde SESSAO_INVALIDA quando o usuário não existe mais', async () => {
      await usuarios.deleteMany({});

      await esperarSessaoInvalida(cookie);
    });

    it('responde SESSAO_INVALIDA quando a loja não existe mais', async () => {
      await lojas.deleteMany({});

      await esperarSessaoInvalida(cookie);
    });
  });

  describe('POST /api/autenticacao/sair', () => {
    it('responde 204, revoga a sessão e apaga o cookie; renovar depois responde SESSAO_INVALIDA', async () => {
      const resposta = await sair(cookie);

      expect(resposta.status).toBe(204);
      expect(resposta.text).toBe('');
      expect(resposta.headers['set-cookie']).toEqual([
        expect.stringMatching(COOKIE_APAGADO),
      ]);
      expect(await sessoes.countDocuments()).toBe(0);
      await esperarSessaoInvalida(cookie);
    });

    it('responde 204 e apaga o cookie sem sessão', async () => {
      const resposta = await request(app.getHttpServer()).post(
        '/api/autenticacao/sair',
      );

      expect(resposta.status).toBe(204);
      expect(resposta.headers['set-cookie']).toEqual([
        expect.stringMatching(COOKIE_APAGADO),
      ]);
      expect(await sessoes.countDocuments()).toBe(1);
    });
  });
});
