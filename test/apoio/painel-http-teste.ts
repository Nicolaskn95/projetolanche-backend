import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  cardapioPainelSchema,
  respostaErroSchema,
  sessaoLojistaSchema,
  type CardapioPainel,
} from '../../src/contratos';
import { lerConfiguracao } from '../../src/compartilhado/configuracao/configuracao';
import { MODELO_SESSOES } from '../../src/modulos/autenticacao/infraestrutura/saida/sessoes.esquema';
import { MODELO_USUARIOS } from '../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import { MODELO_LOJAS } from '../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { assinarTokenDeTeste } from './sessao-ativa-de-teste';

export type Metodo = 'get' | 'post' | 'put' | 'patch' | 'delete';

export const BASE_CARDAPIO = '/api/painel/cardapio';
export const INEXISTENTE = 'ffffffffffffffffffffffff';

/** Chamadas HTTP às rotas do painel sob `base` (o cardápio, se omitida), com a aplicação inteira de pé. */
export function clientePainel(
  app: INestApplication<App>,
  base = BASE_CARDAPIO,
) {
  function chamar(
    metodo: Metodo,
    caminho: string,
    token?: string,
    corpo?: object,
  ) {
    let requisicao = request(app.getHttpServer())[metodo](`${base}${caminho}`);
    if (token !== undefined) {
      requisicao = requisicao.set('Authorization', `Bearer ${token}`);
    }
    return corpo === undefined ? requisicao : requisicao.send(corpo);
  }

  /** Cadastra um lojista com loja própria e devolve o token de acesso. */
  async function cadastrar(prefixo: string): Promise<string> {
    const resposta = await request(app.getHttpServer())
      .post('/api/autenticacao/cadastro')
      .send({
        nome: `Dono ${prefixo}`,
        email: `${prefixo}@exemplo.com`,
        senha: 'Senha-forte-123',
        nomeLoja: `Lanche ${prefixo}`,
        slug: `lanche-${prefixo}`,
      })
      .expect(201);
    return sessaoLojistaSchema.parse(resposta.body).tokenAcesso;
  }

  async function cardapio(token: string): Promise<CardapioPainel> {
    const resposta = await chamar('get', '', token);
    expect(resposta.status).toBe(200);
    return cardapioPainelSchema.parse(resposta.body);
  }

  /** Apaga lojas, usuários, sessões e as coleções pedidas, garantindo os índices. */
  async function limpar(...modelos: string[]): Promise<void> {
    for (const nome of [
      MODELO_LOJAS,
      MODELO_USUARIOS,
      MODELO_SESSOES,
      ...modelos,
    ]) {
      const modelo = app.get<Model<unknown>>(getModelToken(nome), {
        strict: false,
      });
      await modelo.init();
      await modelo.deleteMany({});
    }
  }

  return { chamar, cadastrar, cardapio, limpar };
}

/** Confere status e código de uma resposta de erro no formato da seção 6 e a devolve. */
export function erroDa(
  resposta: request.Response,
  status: number,
  codigo: string,
) {
  expect(resposta.status).toBe(status);
  const erro = respostaErroSchema.parse(resposta.body);
  expect(erro.codigo).toBe(codigo);
  return erro;
}

/** Token de acesso válido do Super Admin, que não entra nas rotas do lojista. */
export function tokenSuperAdmin(): string {
  const { jwtSegredo } = lerConfiguracao(process.env);
  return assinarTokenDeTeste(
    { sub: 'aaaaaaaaaaaaaaaaaaaaaaaa', papel: 'super_admin' },
    { segredo: jwtSegredo, iat: Math.floor(Date.now() / 1000) },
  );
}
