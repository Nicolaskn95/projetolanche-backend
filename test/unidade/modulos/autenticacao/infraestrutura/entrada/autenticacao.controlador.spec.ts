import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  respostaErroSchema,
  sessaoLojistaSchema,
  sessaoSchema,
  type CadastrarLojistaEntrada,
} from '../../../../../../src/contratos';
import {
  CONFIGURACAO,
  type Configuracao,
} from '../../../../../../src/compartilhado/configuracao/configuracao';
import { configurarAplicacao } from '../../../../../../src/compartilhado/configurar-aplicacao';
import { CadastrarLojista } from '../../../../../../src/modulos/autenticacao/aplicacao/casos-de-uso/cadastrar-lojista.caso-de-uso';
import { Entrar } from '../../../../../../src/modulos/autenticacao/aplicacao/casos-de-uso/entrar.caso-de-uso';
import { RenovarSessao } from '../../../../../../src/modulos/autenticacao/aplicacao/casos-de-uso/renovar-sessao.caso-de-uso';
import { Sair } from '../../../../../../src/modulos/autenticacao/aplicacao/casos-de-uso/sair.caso-de-uso';
import { AutenticacaoControlador } from '../../../../../../src/modulos/autenticacao/infraestrutura/entrada/autenticacao.controlador';
import { autenticacaoEmMemoria } from '../../../../../apoio/autenticacao-em-memoria';
import { CONFIGURACAO_TESTE } from '../../../../../apoio/configuracao-teste';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const SENHA = 'senha-forte-123';
const cadastro: CadastrarLojistaEntrada = {
  nome: 'Ana Silva',
  email: 'ana@exemplo.com',
  senha: SENHA,
  nomeLoja: 'Lanche da Ana',
  slug: 'lanche-da-ana',
};

describe('rotas de cadastro e login (HTTP, com adaptadores em memória)', () => {
  let app: INestApplication<App>;
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;
  let registro: RegistroFalso;

  async function subir(ajustes: Partial<Configuracao> = {}): Promise<void> {
    mundo = autenticacaoEmMemoria();
    registro = new RegistroFalso();
    const configuracao = { ...CONFIGURACAO_TESTE, ...ajustes };
    const modulo = await Test.createTestingModule({
      controllers: [AutenticacaoControlador],
      providers: [
        { provide: CadastrarLojista, useValue: mundo.cadastrarLojista },
        { provide: Entrar, useValue: mundo.entrar },
        { provide: RenovarSessao, useValue: mundo.renovarSessao },
        { provide: Sair, useValue: mundo.sair },
        { provide: CONFIGURACAO, useValue: configuracao },
      ],
    }).compile();
    app = modulo.createNestApplication({ logger: registro });
    configurarAplicacao(app, configuracao);
    await app.init();
  }

  const cadastrar = (corpo: object) =>
    request(app.getHttpServer()).post('/api/autenticacao/cadastro').send(corpo);
  const entrar = (corpo: object) =>
    request(app.getHttpServer()).post('/api/autenticacao/entrar').send(corpo);

  function cookieRenovacao(cabecalhos: Record<string, unknown>): string {
    const cookies = cabecalhos['set-cookie'] as string[];
    expect(cookies).toHaveLength(1);
    return cookies[0];
  }

  afterEach(async () => {
    await app.close();
  });

  describe('POST /api/autenticacao/cadastro', () => {
    beforeEach(() => subir());

    it('responde 201 com a sessão do lojista e grava o cookie de renovação', async () => {
      const resposta = await cadastrar(cadastro);

      expect(resposta.status).toBe(201);
      const sessao = sessaoLojistaSchema.parse(resposta.body);
      expect(sessao.loja).toMatchObject({
        nome: 'Lanche da Ana',
        slug: 'lanche-da-ana',
      });
      expect(cookieRenovacao(resposta.headers)).toMatch(
        /^sessao_renovacao=token-renovacao-1; Max-Age=2592000; Path=\/api\/autenticacao; Expires=[^;]+; HttpOnly; SameSite=Lax$/,
      );
    });

    it('não devolve a senha nem o hash dela', async () => {
      const resposta = await cadastrar(cadastro);

      expect(JSON.stringify(resposta.body)).not.toContain(SENHA);
      expect(JSON.stringify(resposta.body)).not.toContain('hash:');
    });

    it.each([
      [
        'reservado',
        'painel',
        'Este endereço é reservado pelo sistema. Escolha outro.',
      ],
      [
        'fora do formato',
        'Lanche_Ana',
        'Use apenas letras minúsculas, números e hífen, começando e terminando com letra ou número.',
      ],
    ])('responde VALIDACAO ao slug %s', async (_caso, slug, mensagem) => {
      const resposta = await cadastrar({ ...cadastro, slug });

      expect(resposta.status).toBe(400);
      expect(respostaErroSchema.parse(resposta.body)).toEqual({
        codigo: 'VALIDACAO',
        mensagem: 'Confira os campos informados.',
        detalhes: [{ campo: 'slug', mensagem }],
      });
      expect(mundo.lojas.lojas).toEqual([]);
    });

    it('responde VALIDACAO ao corpo vazio, com um detalhe por campo', async () => {
      const resposta = await cadastrar({});

      expect(resposta.status).toBe(400);
      expect(
        respostaErroSchema
          .parse(resposta.body)
          .detalhes.map((detalhe) => detalhe.campo),
      ).toEqual(['nome', 'email', 'senha', 'nomeLoja', 'slug']);
    });

    it('responde VALIDACAO sem corpo, com o detalhe no corpo inteiro', async () => {
      const resposta = await request(app.getHttpServer()).post(
        '/api/autenticacao/cadastro',
      );

      expect(resposta.status).toBe(400);
      expect(
        respostaErroSchema
          .parse(resposta.body)
          .detalhes.map((detalhe) => detalhe.campo),
      ).toEqual(['']);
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
      expect(resposta.headers['set-cookie']).toBeUndefined();
    });

    it('responde 409 EMAIL_JA_CADASTRADO ao e-mail já usado', async () => {
      await cadastrar(cadastro);

      const resposta = await cadastrar({ ...cadastro, slug: 'outra-loja' });

      expect(resposta.status).toBe(409);
      expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
        'EMAIL_JA_CADASTRADO',
      );
    });
  });

  describe('POST /api/autenticacao/entrar', () => {
    beforeEach(async () => {
      await subir();
      await cadastrar(cadastro);
    });

    it('responde 200 com a sessão e grava um cookie de renovação novo', async () => {
      const resposta = await entrar({ email: 'ana@exemplo.com', senha: SENHA });

      expect(resposta.status).toBe(200);
      expect(sessaoSchema.parse(resposta.body).papel).toBe('lojista');
      expect(cookieRenovacao(resposta.headers)).toMatch(
        /^sessao_renovacao=token-renovacao-2; Max-Age=2592000; Path=\/api\/autenticacao; .*HttpOnly; SameSite=Lax$/,
      );
    });

    it('responde o mesmo 401 CREDENCIAIS_INVALIDAS a senha errada e a e-mail inexistente', async () => {
      const senhaErrada = await entrar({
        email: 'ana@exemplo.com',
        senha: 'errada',
      });
      const emailInexistente = await entrar({
        email: 'ninguem@exemplo.com',
        senha: SENHA,
      });

      expect(senhaErrada.status).toBe(401);
      expect(respostaErroSchema.parse(senhaErrada.body)).toEqual({
        codigo: 'CREDENCIAIS_INVALIDAS',
        mensagem: 'E-mail ou senha incorretos.',
        detalhes: [],
      });
      expect(emailInexistente.status).toBe(401);
      expect(emailInexistente.body).toEqual(senhaErrada.body);
      expect(senhaErrada.headers['set-cookie']).toBeUndefined();
    });

    it('responde VALIDACAO a e-mail inválido e senha vazia', async () => {
      const resposta = await entrar({ email: 'nao-e-email', senha: '' });

      expect(resposta.status).toBe(400);
      expect(respostaErroSchema.parse(resposta.body).detalhes).toEqual([
        { campo: 'email', mensagem: 'E-mail inválido.' },
        { campo: 'senha', mensagem: 'Informe a senha.' },
      ]);
    });

    it('em falha inesperada responde ERRO_INTERNO sem a senha na resposta nem no log', async () => {
      mundo.usuarios.buscarPorEmail = () =>
        Promise.reject(new Error('banco fora do ar'));

      const resposta = await entrar({ email: 'ana@exemplo.com', senha: SENHA });

      expect(resposta.status).toBe(500);
      expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
        'ERRO_INTERNO',
      );
      expect(registro.erros.join('\n')).toContain('banco fora do ar');
      expect(registro.erros.join('\n')).not.toContain(SENHA);
      expect(JSON.stringify(resposta.body)).not.toContain(SENHA);
    });
  });

  it('grava o cookie com Domain e Secure quando a configuração pede', async () => {
    await subir({
      cookieDominio: 'seusaas.com',
      cookieSeguro: true,
      sessaoValidadeDias: 1,
    });

    const resposta = await cadastrar(cadastro);

    expect(cookieRenovacao(resposta.headers)).toMatch(
      /^sessao_renovacao=token-renovacao-1; Max-Age=86400; Domain=seusaas\.com; Path=\/api\/autenticacao; .*HttpOnly; Secure; SameSite=Lax$/,
    );
  });
});

const COOKIE_APAGADO =
  /^sessao_renovacao=; Path=\/api\/autenticacao; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax$/;

describe('rotas de renovação e saída (HTTP, com adaptadores em memória)', () => {
  let app: INestApplication<App>;
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;

  async function subir(ajustes: Partial<Configuracao> = {}): Promise<void> {
    mundo = autenticacaoEmMemoria();
    await mundo.cadastrarLojista.executar({
      nome: 'Ana Silva',
      email: 'ana@exemplo.com',
      senha: 'senha-forte-123',
      nomeLoja: 'Lanche da Ana',
      slug: 'lanche-da-ana',
    });
    const configuracao = { ...CONFIGURACAO_TESTE, ...ajustes };
    const modulo = await Test.createTestingModule({
      controllers: [AutenticacaoControlador],
      providers: [
        { provide: CadastrarLojista, useValue: mundo.cadastrarLojista },
        { provide: Entrar, useValue: mundo.entrar },
        { provide: RenovarSessao, useValue: mundo.renovarSessao },
        { provide: Sair, useValue: mundo.sair },
        { provide: CONFIGURACAO, useValue: configuracao },
      ],
    }).compile();
    app = modulo.createNestApplication({ logger: new RegistroFalso() });
    configurarAplicacao(app, configuracao);
    await app.init();
  }

  function comCookie(caminho: string, cookie?: string) {
    const requisicao = request(app.getHttpServer()).post(caminho);
    return cookie === undefined ? requisicao : requisicao.set('Cookie', cookie);
  }
  const renovar = (cookie?: string) =>
    comCookie('/api/autenticacao/renovar', cookie);
  const sair = (cookie?: string) => comCookie('/api/autenticacao/sair', cookie);

  function cookieDaResposta(cabecalhos: Record<string, unknown>): string {
    const cookies = cabecalhos['set-cookie'] as string[];
    expect(cookies).toHaveLength(1);
    return cookies[0];
  }

  afterEach(async () => {
    await app.close();
  });

  describe('POST /api/autenticacao/renovar', () => {
    beforeEach(() => subir());

    it('responde 200 com a sessão e regrava o cookie com o mesmo token de renovação', async () => {
      const resposta = await renovar('sessao_renovacao=token-renovacao-1');

      expect(resposta.status).toBe(200);
      expect(sessaoSchema.parse(resposta.body)).toMatchObject({
        papel: 'lojista',
        usuario: { nome: 'Ana Silva' },
        loja: { slug: 'lanche-da-ana' },
      });
      expect(resposta.body).not.toHaveProperty('tokenRenovacao');
      expect(cookieDaResposta(resposta.headers)).toMatch(
        /^sessao_renovacao=token-renovacao-1; Max-Age=2592000; Path=\/api\/autenticacao; Expires=[^;]+; HttpOnly; SameSite=Lax$/,
      );
    });

    it.each([
      ['sem cookie', undefined],
      ['com cookie desconhecido', 'sessao_renovacao=token-desconhecido'],
      ['com cookie vazio', 'sessao_renovacao='],
      ['com cookie em formato JSON do cookie-parser', 'sessao_renovacao=j:{}'],
    ])(
      'responde 401 SESSAO_INVALIDA e apaga o cookie %s',
      async (_caso, cookie) => {
        const resposta = await renovar(cookie);

        expect(resposta.status).toBe(401);
        expect(respostaErroSchema.parse(resposta.body)).toEqual({
          codigo: 'SESSAO_INVALIDA',
          mensagem: 'Sua sessão terminou. Entre de novo.',
          detalhes: [],
        });
        expect(cookieDaResposta(resposta.headers)).toMatch(COOKIE_APAGADO);
      },
    );

    it('em falha inesperada responde ERRO_INTERNO e mantém o cookie', async () => {
      mundo.sessoes.buscarPorTokenHash = () =>
        Promise.reject(new Error('banco fora do ar'));

      const resposta = await renovar('sessao_renovacao=token-renovacao-1');

      expect(resposta.status).toBe(500);
      expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
        'ERRO_INTERNO',
      );
      expect(resposta.headers['set-cookie']).toBeUndefined();
    });
  });

  describe('POST /api/autenticacao/sair', () => {
    beforeEach(() => subir());

    it('responde 204 sem corpo, revoga a sessão e apaga o cookie', async () => {
      const resposta = await sair('sessao_renovacao=token-renovacao-1');

      expect(resposta.status).toBe(204);
      expect(resposta.text).toBe('');
      expect(cookieDaResposta(resposta.headers)).toMatch(COOKIE_APAGADO);
      expect(mundo.sessoes.sessoes).toEqual([]);
    });

    it('depois de sair, renovar responde SESSAO_INVALIDA', async () => {
      await sair('sessao_renovacao=token-renovacao-1');

      const resposta = await renovar('sessao_renovacao=token-renovacao-1');

      expect(resposta.status).toBe(401);
      expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
        'SESSAO_INVALIDA',
      );
    });

    it('responde 204 e apaga o cookie mesmo sem sessão', async () => {
      const resposta = await sair();

      expect(resposta.status).toBe(204);
      expect(cookieDaResposta(resposta.headers)).toMatch(COOKIE_APAGADO);
      expect(mundo.sessoes.sessoes).toHaveLength(1);
    });
  });

  it('apaga o cookie com o mesmo Domain e Secure com que foi gravado', async () => {
    await subir({ cookieDominio: 'seusaas.com', cookieSeguro: true });

    const resposta = await sair('sessao_renovacao=token-renovacao-1');

    expect(cookieDaResposta(resposta.headers)).toMatch(
      /^sessao_renovacao=; Domain=seusaas\.com; Path=\/api\/autenticacao; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Lax$/,
    );
  });
});
