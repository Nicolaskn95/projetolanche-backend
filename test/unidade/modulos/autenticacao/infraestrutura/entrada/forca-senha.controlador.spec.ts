import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  REGRAS_FORCA_SENHA,
  respostaErroSchema,
} from '../../../../../../src/contratos';
import { normalizarEmail } from '../../../../../../src/modulos/autenticacao/dominio/usuario';
import { autenticacaoEmMemoria } from '../../../../../apoio/autenticacao-em-memoria';
import { CONFIGURACAO_TESTE } from '../../../../../apoio/configuracao-teste';
import { assinarToken } from '../../../../../apoio/controlador-acesso-teste';
import { subirControladorAutenticacao } from '../../../../../apoio/controlador-autenticacao-teste';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const SENHA_ANTIGA = 'Senha-forte-123';
const SENHA_FRACA_ANTIGA = 'senhafraca';

const mensagemDe = (chave: (typeof REGRAS_FORCA_SENHA)[number]['chave']) =>
  REGRAS_FORCA_SENHA.find((regra) => regra.chave === chave)?.mensagem;

/** Cada senha quebra exatamente um critério (RF21, resposta R3-1 (a)). */
const SENHAS_FRACAS: ReadonlyArray<[string, string, string | undefined]> = [
  ['sem maiúscula', 'senha-nova-456', mensagemDe('maiuscula')],
  ['sem minúscula', 'SENHA-NOVA-456', mensagemDe('minuscula')],
  ['sem número', 'Senha-nova-abc', mensagemDe('numero')],
  ['com 7 caracteres', 'Senh-45', mensagemDe('tamanho')],
];
const SENHAS_FORTES: ReadonlyArray<[string, string]> = [
  ['com exatamente 8 caracteres', 'Senha-45'],
  ['com maiúscula acentuada e minúscula acentuada', 'ésenha1É'],
];

describe('regra de força da senha nova (HTTP, com adaptadores em memória)', () => {
  let app: INestApplication<App>;
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;
  let tokenLojista: string;
  let tokenSuperAdmin: string;

  const tokenDe = (tokenAcesso: string) =>
    assinarToken(JSON.parse(tokenAcesso) as object);
  const enviar = (
    metodo: 'put' | 'post',
    caminho: string,
    corpo: object,
    token?: string,
  ) => {
    const requisicao = request(app.getHttpServer())[metodo](caminho);
    return (
      token === undefined
        ? requisicao
        : requisicao.set('Authorization', `Bearer ${token}`)
    ).send(corpo);
  };

  const rotas: ReadonlyArray<[string, (novaSenha: string) => request.Test]> = [
    [
      'cadastro',
      (senha) =>
        enviar('post', '/api/autenticacao/cadastro', {
          nome: 'Caio Dias',
          email: 'caio@exemplo.com',
          senha,
          nomeLoja: 'Lanche do Caio',
          slug: 'lanche-do-caio',
        }),
    ],
    [
      'redefinição',
      (novaSenha) =>
        enviar('post', '/api/autenticacao/redefinicao-senha', {
          token: 'token-qualquer',
          novaSenha,
        }),
    ],
    [
      'troca do lojista',
      (novaSenha) =>
        enviar(
          'put',
          '/api/painel/senha',
          { senhaAtual: SENHA_ANTIGA, novaSenha },
          tokenLojista,
        ),
    ],
    [
      'troca do Super Admin',
      (novaSenha) =>
        enviar(
          'put',
          '/api/admin/senha',
          { senhaAtual: SENHA_ANTIGA, novaSenha },
          tokenSuperAdmin,
        ),
    ],
  ];

  beforeEach(async () => {
    mundo = autenticacaoEmMemoria();
    const ana = await mundo.cadastrarLojista.executar({
      nome: 'Ana Silva',
      email: 'ana@exemplo.com',
      senha: SENHA_ANTIGA,
      nomeLoja: 'Lanche da Ana',
      slug: 'lanche-da-ana',
    });
    mundo.usuarios.usuarios.push({
      id: '0000000000000000000000bb',
      nome: 'Root',
      email: normalizarEmail('root@exemplo.com'),
      senhaHash: `hash:${SENHA_ANTIGA}`,
      papel: 'super_admin',
    });
    mundo.usuarios.usuarios.push({
      id: '0000000000000000000000cc',
      nome: 'Dora',
      email: normalizarEmail('dora@exemplo.com'),
      senhaHash: `hash:${SENHA_FRACA_ANTIGA}`,
      papel: 'super_admin',
    });
    const root = await mundo.entrar.executar({
      email: 'root@exemplo.com',
      senha: SENHA_ANTIGA,
    });
    tokenLojista = tokenDe(ana.sessao.tokenAcesso);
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

  describe.each(rotas)('%s', (_nome, chamar) => {
    it.each(SENHAS_FRACAS)(
      'recusa a senha %s com 400 VALIDACAO e a mensagem do critério',
      async (_caso, senha, mensagem) => {
        const resposta = await chamar(senha);

        expect(resposta.status).toBe(400);
        const erro = respostaErroSchema.parse(resposta.body);
        expect(erro.codigo).toBe('VALIDACAO');
        expect(erro.detalhes.map((detalhe) => detalhe.mensagem)).toEqual([
          mensagem,
        ]);
      },
    );

    it.each(SENHAS_FORTES)(
      'aceita a senha %s (passa da validação)',
      async (_caso, senha) => {
        const resposta = await chamar(senha);

        expect(resposta.status).not.toBe(400);
      },
    );
  });

  it('usuário com senha antiga fraca continua fazendo login', async () => {
    const resposta = await enviar('post', '/api/autenticacao/entrar', {
      email: 'dora@exemplo.com',
      senha: SENHA_FRACA_ANTIGA,
    });

    expect(resposta.status).toBe(200);
  });

  it('a senha atual da troca não passa pela regra de força', async () => {
    mundo.usuarios.usuarios[0] = {
      ...mundo.usuarios.usuarios[0],
      senhaHash: `hash:${SENHA_FRACA_ANTIGA}`,
    };

    const resposta = await enviar(
      'put',
      '/api/painel/senha',
      { senhaAtual: SENHA_FRACA_ANTIGA, novaSenha: 'Senha-nova-456' },
      tokenLojista,
    );

    expect(resposta.status).toBe(204);
  });
});
