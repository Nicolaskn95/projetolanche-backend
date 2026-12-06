import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  respostaErroSchema,
  sessaoLojistaSchema,
  sessaoSchema,
  type Sessao,
} from '../../../../src/contratos';
import { CriarPrimeiroSuperAdmin } from '../../../../src/modulos/autenticacao/aplicacao/casos-de-uso/criar-primeiro-super-admin.caso-de-uso';
import { MODELO_SESSOES } from '../../../../src/modulos/autenticacao/infraestrutura/saida/sessoes.esquema';
import { MODELO_USUARIOS } from '../../../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import { MODELO_LOJAS } from '../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { subirAplicacao } from '../../../apoio/aplicacao-teste';
import {
  aguardar,
  conectado,
  conectar,
  escutar,
} from '../../../apoio/tempo-real-teste';

const SENHA_ANTIGA = 'Senha-forte-123';
const SENHA_NOVA = 'Senha-nova-456';
const CAMINHO_LOJISTA = '/api/painel/senha';
const CAMINHO_ADMIN = '/api/admin/senha';

interface Aparelho {
  readonly sessao: Sessao;
  /** `nome=valor` do cookie de renovação, como o navegador o devolve. */
  readonly cookie: string;
}

describe('troca de senha pelo perfil (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let base: string;
  const abertos: Socket[] = [];

  const entrar = async (
    email: string,
    senha = SENHA_ANTIGA,
  ): Promise<Aparelho> => {
    const resposta = await request(app.getHttpServer())
      .post('/api/autenticacao/entrar')
      .send({ email, senha })
      .expect(200);
    const [cabecalho] = resposta.headers['set-cookie'] as unknown as string[];
    return {
      sessao: sessaoSchema.parse(resposta.body),
      cookie: cabecalho.split(';')[0],
    };
  };
  const cadastrar = async (prefixo: string): Promise<Aparelho> => {
    const resposta = await request(app.getHttpServer())
      .post('/api/autenticacao/cadastro')
      .send({
        nome: `Dono ${prefixo}`,
        email: `${prefixo}@exemplo.com`,
        senha: SENHA_ANTIGA,
        nomeLoja: `Lanche ${prefixo}`,
        slug: `lanche-${prefixo}`,
      })
      .expect(201);
    const [cabecalho] = resposta.headers['set-cookie'] as unknown as string[];
    return {
      sessao: sessaoLojistaSchema.parse(resposta.body),
      cookie: cabecalho.split(';')[0],
    };
  };
  const trocar = (
    aparelho: Aparelho | null,
    corpo: object = { senhaAtual: SENHA_ANTIGA, novaSenha: SENHA_NOVA },
    caminho = CAMINHO_LOJISTA,
  ) => {
    const requisicao = request(app.getHttpServer()).put(caminho);
    return (
      aparelho === null
        ? requisicao
        : requisicao.set(
            'Authorization',
            `Bearer ${aparelho.sessao.tokenAcesso}`,
          )
    ).send(corpo);
  };
  const usar = (aparelho: Aparelho) =>
    request(app.getHttpServer())
      .get('/api/painel/cardapio')
      .set('Authorization', `Bearer ${aparelho.sessao.tokenAcesso}`);
  const renovar = (aparelho: Aparelho) =>
    request(app.getHttpServer())
      .post('/api/autenticacao/renovar')
      .set('Cookie', aparelho.cookie);
  const codigoDe = (resposta: request.Response) =>
    respostaErroSchema.parse(resposta.body).codigo;
  const abrirPainel = (aparelho: Aparelho) => {
    const socket = conectar(base, '/painel', {
      tokenAcesso: aparelho.sessao.tokenAcesso,
    });
    abertos.push(socket);
    return conectado(socket);
  };

  let ana1: Aparelho;
  let ana2: Aparelho;
  let bruno: Aparelho;

  beforeAll(async () => {
    app = await subirAplicacao();
    base = await escutar(app);
  });

  beforeEach(async () => {
    for (const nome of [MODELO_LOJAS, MODELO_USUARIOS, MODELO_SESSOES]) {
      const modelo = app.get<Model<unknown>>(getModelToken(nome), {
        strict: false,
      });
      await modelo.init();
      await modelo.deleteMany({});
    }
    ana1 = await cadastrar('ana');
    ana2 = await entrar('ana@exemplo.com');
    bruno = await cadastrar('bruno');
  });

  afterEach(() => {
    abertos.splice(0).forEach((socket) => socket.close());
  });

  afterAll(async () => {
    await app.close();
  });

  it('senha atual errada: 422 SENHA_ATUAL_INCORRETA e nada muda', async () => {
    const resposta = await trocar(ana1, {
      senhaAtual: 'Senha-errada-999',
      novaSenha: SENHA_NOVA,
    });

    expect(resposta.status).toBe(422);
    expect(codigoDe(resposta)).toBe('SENHA_ATUAL_INCORRETA');
    expect((await usar(ana2)).status).toBe(200);
    await entrar('ana@exemplo.com', SENHA_ANTIGA);
  });

  it('nova senha fora de senhaSchema: 400 VALIDACAO', async () => {
    const resposta = await trocar(ana1, {
      senhaAtual: SENHA_ANTIGA,
      novaSenha: 'fraca',
    });

    expect(resposta.status).toBe(400);
    expect(codigoDe(resposta)).toBe('VALIDACAO');
  });

  it('sem token: 401 NAO_AUTENTICADO', async () => {
    expect((await trocar(null)).status).toBe(401);
  });

  describe('com dois aparelhos do mesmo usuário e uma sessão de outro usuário', () => {
    beforeEach(async () => {
      const resposta = await trocar(ana1);
      expect(resposta.status).toBe(204);
    });

    it('login com a senha nova funciona e com a antiga não', async () => {
      await entrar('ana@exemplo.com', SENHA_NOVA);
      await request(app.getHttpServer())
        .post('/api/autenticacao/entrar')
        .send({ email: 'ana@exemplo.com', senha: SENHA_ANTIGA })
        .expect(401);
    });

    it('o aparelho que trocou segue usando o token e renovando', async () => {
      expect((await usar(ana1)).status).toBe(200);
      expect((await renovar(ana1)).status).toBe(200);
    });

    it('o outro aparelho recebe NAO_AUTENTICADO na requisição seguinte e SESSAO_INVALIDA ao renovar', async () => {
      const usada = await usar(ana2);
      expect(usada.status).toBe(401);
      expect(codigoDe(usada)).toBe('NAO_AUTENTICADO');

      const renovada = await renovar(ana2);
      expect(renovada.status).toBe(401);
      expect(codigoDe(renovada)).toBe('SESSAO_INVALIDA');
    });

    it('a sessão de outro usuário não muda', async () => {
      expect((await usar(bruno)).status).toBe(200);
      expect((await renovar(bruno)).status).toBe(200);
    });
  });

  it('derruba a conexão /painel das sessões encerradas, e só delas', async () => {
    const painelAna1 = await abrirPainel(ana1);
    const painelAna2 = await abrirPainel(ana2);
    const painelBruno = await abrirPainel(bruno);

    expect((await trocar(ana1)).status).toBe(204);

    await aguardar(() => !painelAna2.connected);
    expect(painelAna2.connected).toBe(false);
    expect(painelAna1.connected).toBe(true);
    expect(painelBruno.connected).toBe(true);
  });

  it('a conexão /painel de sessão já encerrada é recusada com NAO_AUTENTICADO', async () => {
    await trocar(ana1);
    const socket = conectar(base, '/painel', {
      tokenAcesso: ana2.sessao.tokenAcesso,
    });
    abertos.push(socket);

    await expect(conectado(socket)).rejects.toMatchObject({
      message: 'NAO_AUTENTICADO',
    });
  });

  it('sair derruba o token da sessão na hora', async () => {
    expect((await usar(ana2)).status).toBe(200);

    await request(app.getHttpServer())
      .post('/api/autenticacao/sair')
      .set('Cookie', ana2.cookie)
      .expect(204);

    expect(codigoDe(await usar(ana2))).toBe('NAO_AUTENTICADO');
    expect((await usar(ana1)).status).toBe(200);
  });

  it('lojista com a loja bloqueada ainda troca a senha', async () => {
    const lojas = app.get<Model<unknown>>(getModelToken(MODELO_LOJAS), {
      strict: false,
    });
    await lojas.updateMany(
      {},
      { $set: { situacao: 'bloqueada', bloqueadaPeloSuperAdmin: true } },
    );

    expect((await trocar(ana1)).status).toBe(204);
  });

  describe('Super Admin', () => {
    let admin1: Aparelho;
    let admin2: Aparelho;

    beforeEach(async () => {
      await app.get(CriarPrimeiroSuperAdmin).executar({
        email: 'dono@plataforma.com',
        senha: SENHA_ANTIGA,
      });
      admin1 = await entrar('dono@plataforma.com');
      admin2 = await entrar('dono@plataforma.com');
    });

    it('troca a própria senha em /api/admin/senha e encerra os outros aparelhos', async () => {
      const resposta = await trocar(
        admin1,
        { senhaAtual: SENHA_ANTIGA, novaSenha: SENHA_NOVA },
        CAMINHO_ADMIN,
      );

      expect(resposta.status).toBe(204);
      await entrar('dono@plataforma.com', SENHA_NOVA);
      expect((await renovar(admin1)).status).toBe(200);
      expect(codigoDe(await renovar(admin2))).toBe('SESSAO_INVALIDA');
    });

    it('lojista em /api/admin/senha e Super Admin em /api/painel/senha: 403 ACESSO_NEGADO', async () => {
      const doLojista = await trocar(ana1, undefined, CAMINHO_ADMIN);
      const doAdmin = await trocar(admin1, undefined, CAMINHO_LOJISTA);

      expect([doLojista.status, doAdmin.status]).toEqual([403, 403]);
      expect(codigoDe(doLojista)).toBe('ACESSO_NEGADO');
      expect(codigoDe(doAdmin)).toBe('ACESSO_NEGADO');
    });
  });
});
