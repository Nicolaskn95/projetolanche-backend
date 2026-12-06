import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  NOME_COOKIE_RENOVACAO,
  respostaErroSchema,
} from '../../../../../../src/contratos';
import { normalizarEmail } from '../../../../../../src/modulos/autenticacao/dominio/usuario';
import { autenticacaoEmMemoria } from '../../../../../apoio/autenticacao-em-memoria';
import { CONFIGURACAO_TESTE } from '../../../../../apoio/configuracao-teste';
import { assinarToken } from '../../../../../apoio/controlador-acesso-teste';
import { subirControladorAutenticacao } from '../../../../../apoio/controlador-autenticacao-teste';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const SENHA_ANTIGA = 'Senha-forte-123';
const SENHA_NOVA = 'Senha-nova-456';

describe('rotas de troca de senha pelo perfil (HTTP, com adaptadores em memória)', () => {
  let app: INestApplication<App>;
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;
  let tokenAparelhoA: string;
  let tokenAparelhoB: string;
  let tokenBruno: string;
  let tokenSuperAdmin: string;

  /** O token do emissor falso é o conteúdo em JSON; aqui ele é assinado como o real. */
  const tokenDe = (tokenAcesso: string) =>
    assinarToken(JSON.parse(tokenAcesso) as object);
  const painel = (corpo: object, token?: string) =>
    enviar('/api/painel/senha', corpo, token);
  const admin = (corpo: object, token?: string) =>
    enviar('/api/admin/senha', corpo, token);
  function enviar(caminho: string, corpo: object, token?: string) {
    const requisicao = request(app.getHttpServer()).put(caminho);
    return (
      token === undefined
        ? requisicao
        : requisicao.set('Authorization', `Bearer ${token}`)
    ).send(corpo);
  }
  const correta = { senhaAtual: SENHA_ANTIGA, novaSenha: SENHA_NOVA };

  beforeEach(async () => {
    mundo = autenticacaoEmMemoria();
    const sessaoAna = await mundo.cadastrarLojista.executar({
      nome: 'Ana Silva',
      email: 'ana@exemplo.com',
      senha: SENHA_ANTIGA,
      nomeLoja: 'Lanche da Ana',
      slug: 'lanche-da-ana',
    });
    const bruno = await mundo.cadastrarLojista.executar({
      nome: 'Bruno Lima',
      email: 'bruno@exemplo.com',
      senha: SENHA_ANTIGA,
      nomeLoja: 'Lanche do Bruno',
      slug: 'lanche-do-bruno',
    });
    const aparelhoB = await mundo.entrar.executar({
      email: 'ana@exemplo.com',
      senha: SENHA_ANTIGA,
    });
    mundo.usuarios.usuarios.push({
      id: '0000000000000000000000bb',
      nome: 'Root',
      email: normalizarEmail('root@exemplo.com'),
      senhaHash: `hash:${SENHA_ANTIGA}`,
      papel: 'super_admin',
    });
    const root = await mundo.entrar.executar({
      email: 'root@exemplo.com',
      senha: SENHA_ANTIGA,
    });
    tokenAparelhoA = tokenDe(sessaoAna.sessao.tokenAcesso);
    tokenAparelhoB = tokenDe(aparelhoB.sessao.tokenAcesso);
    tokenBruno = tokenDe(bruno.sessao.tokenAcesso);
    tokenSuperAdmin = tokenDe(root.sessao.tokenAcesso);
    app = await subirControladorAutenticacao(
      mundo,
      CONFIGURACAO_TESTE,
      new RegistroFalso(),
    );
  });

  afterEach(async () => {
    await app.close();
  });

  function esperarErro(
    resposta: request.Response,
    status: number,
    codigo: string,
  ) {
    expect(resposta.status).toBe(status);
    expect(respostaErroSchema.parse(resposta.body).codigo).toBe(codigo);
  }

  it('lojista troca a senha: 204 sem corpo', async () => {
    const resposta = await painel(correta, tokenAparelhoA);

    expect(resposta.status).toBe(204);
    expect(resposta.body).toEqual({});
    expect(mundo.usuarios.usuarios[0].senhaHash).toBe(`hash:${SENHA_NOVA}`);
  });

  it('Super Admin troca a própria senha em /api/admin/senha', async () => {
    const resposta = await admin(correta, tokenSuperAdmin);

    expect(resposta.status).toBe(204);
    expect(mundo.usuarios.usuarios[2].senhaHash).toBe(`hash:${SENHA_NOVA}`);
  });

  it('senha atual errada: 422 SENHA_ATUAL_INCORRETA e nada muda', async () => {
    const resposta = await painel(
      { senhaAtual: 'Senha-errada-999', novaSenha: SENHA_NOVA },
      tokenAparelhoA,
    );

    esperarErro(resposta, 422, 'SENHA_ATUAL_INCORRETA');
    expect(mundo.usuarios.usuarios[0].senhaHash).toBe(`hash:${SENHA_ANTIGA}`);
    expect((await painel(correta, tokenAparelhoB)).status).toBe(204);
  });

  it('nova senha fora da regra: 400 VALIDACAO', async () => {
    const resposta = await painel(
      { senhaAtual: SENHA_ANTIGA, novaSenha: 'fraca' },
      tokenAparelhoA,
    );

    esperarErro(resposta, 400, 'VALIDACAO');
    expect(mundo.usuarios.usuarios[0].senhaHash).toBe(`hash:${SENHA_ANTIGA}`);
  });

  it('depois da troca, o aparelho que trocou segue valendo e o outro recebe NAO_AUTENTICADO na requisição seguinte', async () => {
    await painel(correta, tokenAparelhoA);

    esperarErro(await painel(correta, tokenAparelhoB), 401, 'NAO_AUTENTICADO');
    expect(
      (
        await painel(
          { senhaAtual: SENHA_NOVA, novaSenha: 'Outra-senha-789' },
          tokenAparelhoA,
        )
      ).status,
    ).toBe(204);
  });

  it('a troca de um usuário não derruba a sessão de outro', async () => {
    await painel(correta, tokenAparelhoA);

    expect((await painel(correta, tokenBruno)).status).toBe(204);
  });

  it('a renovação da sessão encerrada responde SESSAO_INVALIDA', async () => {
    await painel(correta, tokenAparelhoA);

    const resposta = await request(app.getHttpServer())
      .post('/api/autenticacao/renovar')
      .set('Cookie', [`${NOME_COOKIE_RENOVACAO}=token-renovacao-3`]);

    esperarErro(resposta, 401, 'SESSAO_INVALIDA');
  });

  it('lojista em /api/admin/senha e Super Admin em /api/painel/senha: 403 ACESSO_NEGADO', async () => {
    esperarErro(await admin(correta, tokenAparelhoA), 403, 'ACESSO_NEGADO');
    esperarErro(await painel(correta, tokenSuperAdmin), 403, 'ACESSO_NEGADO');
  });

  it('sem token: 401 NAO_AUTENTICADO', async () => {
    esperarErro(await painel(correta), 401, 'NAO_AUTENTICADO');
    esperarErro(await admin(correta), 401, 'NAO_AUTENTICADO');
  });

  it('token sem sid (anterior à rc.3): 401 NAO_AUTENTICADO', async () => {
    const semSid = {
      sub: mundo.usuarios.usuarios[0].id,
      papel: 'lojista',
      tenantId: mundo.lojas.lojas[0].id,
    };

    esperarErro(
      await painel(correta, assinarToken(semSid)),
      401,
      'NAO_AUTENTICADO',
    );
  });
});
