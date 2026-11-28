import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  respostaErroSchema,
  sessaoSuperAdminSchema,
} from '../../../../src/contratos';
import { CriarPrimeiroSuperAdmin } from '../../../../src/modulos/autenticacao/aplicacao/casos-de-uso/criar-primeiro-super-admin.caso-de-uso';
import { executarComandoCriarSuperAdmin } from '../../../../src/modulos/autenticacao/infraestrutura/entrada/comando-criar-super-admin';
import {
  MODELO_SESSOES,
  type DocumentoSessao,
} from '../../../../src/modulos/autenticacao/infraestrutura/saida/sessoes.esquema';
import {
  MODELO_USUARIOS,
  type DocumentoUsuario,
} from '../../../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import { subirAplicacao } from '../../../apoio/aplicacao-teste';

const SENHA = 'senha-forte-123';
const AMBIENTE = {
  SUPER_ADMIN_EMAIL: 'Dono@Plataforma.com',
  SUPER_ADMIN_SENHA: SENHA,
};

describe('comando criar-super-admin (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let usuarios: Model<DocumentoUsuario>;
  let sessoes: Model<DocumentoSessao>;
  let saida: string[];

  beforeAll(async () => {
    app = await subirAplicacao();
    usuarios = app.get(getModelToken(MODELO_USUARIOS), { strict: false });
    sessoes = app.get(getModelToken(MODELO_SESSOES), { strict: false });
  });

  beforeEach(async () => {
    for (const modelo of [usuarios, sessoes] as Model<unknown>[]) {
      await modelo.init();
      await modelo.deleteMany({});
    }
    saida = [];
  });

  afterAll(async () => {
    await app.close();
  });

  const comando = () =>
    executarComandoCriarSuperAdmin(
      AMBIENTE,
      app.get(CriarPrimeiroSuperAdmin),
      (texto) => saida.push(texto),
    );

  it('RF14: cria o super_admin sem tenantId, e-mail em minúsculas e senha em argon2id; repetir não muda nada', async () => {
    expect(await comando()).toBe(0);
    const [criado] = await usuarios.find().lean();
    expect(criado).toMatchObject({
      papel: 'super_admin',
      email: 'dono@plataforma.com',
    });
    expect(criado.tenantId).toBeUndefined();
    expect(criado.senhaHash).toMatch(/^\$argon2id\$/);

    saida = [];
    expect(await comando()).toBe(0);
    expect(saida).toEqual(['Super Admin já existe']);
    expect(await usuarios.countDocuments()).toBe(1);
    expect((await usuarios.findOne().lean())?.senhaHash).toBe(criado.senhaHash);
  });

  it('login e renovação do usuário criado dão sessão sem loja, e o painel o recusa', async () => {
    await comando();

    const entrada = await request(app.getHttpServer())
      .post('/api/autenticacao/entrar')
      .send({ email: 'dono@plataforma.com', senha: SENHA });
    expect(entrada.status).toBe(200);
    const sessao = sessaoSuperAdminSchema.parse(entrada.body);
    expect(sessao.papel).toBe('super_admin');
    expect(sessao).not.toHaveProperty('loja');

    const renovada = await request(app.getHttpServer())
      .post('/api/autenticacao/renovar')
      .set('Cookie', (entrada.headers['set-cookie'] as unknown as string[])[0])
      .send();
    expect(renovada.status).toBe(200);
    expect(sessaoSuperAdminSchema.parse(renovada.body).papel).toBe(
      'super_admin',
    );
    expect(renovada.body).not.toHaveProperty('loja');

    const painel = await request(app.getHttpServer())
      .get('/api/painel/loja')
      .set('Authorization', `Bearer ${sessao.tokenAcesso}`);
    expect(painel.status).toBe(403);
    expect(respostaErroSchema.parse(painel.body).codigo).toBe('ACESSO_NEGADO');
  });

  it('RNF08: nada do comando nem do banco expõe a senha em texto', async () => {
    await comando();

    expect(saida.join('\n')).not.toContain(SENHA);
    expect(JSON.stringify(await usuarios.find().lean())).not.toContain(SENHA);
  });
});
