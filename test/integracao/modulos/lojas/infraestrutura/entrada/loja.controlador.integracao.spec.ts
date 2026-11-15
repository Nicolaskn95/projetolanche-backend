import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  lojaPainelSchema,
  respostaErroSchema,
  sessaoLojistaSchema,
  type AtualizarDadosLojaEntrada,
  type HorariosSemana,
  type LojaPainel,
} from '../../../../../../src/contratos';
import { lerConfiguracao } from '../../../../../../src/compartilhado/configuracao/configuracao';
import { MODELO_SESSOES } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/sessoes.esquema';
import { MODELO_USUARIOS } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import { MODELO_LOJAS } from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { assinarToken } from '../../../../../apoio/controlador-acesso-teste';

const SEMANA_VAZIA: HorariosSemana = {
  domingo: [],
  segunda: [],
  terca: [],
  quarta: [],
  quinta: [],
  sexta: [],
  sabado: [],
};

const DADOS: AtualizarDadosLojaEntrada = {
  nome: 'Lanche da Ana Renovado',
  telefone: '11987654321',
  endereco: {
    cep: '01310100',
    logradouro: 'Avenida Paulista',
    numero: '1000',
    complemento: null,
    bairro: 'Bela Vista',
    cidade: 'São Paulo',
    uf: 'SP',
  },
};

interface Lojista {
  token: string;
  lojaId: string;
}

describe('rotas do painel da loja (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let ana: Lojista;
  let beto: Lojista;

  async function cadastrar(prefixo: string): Promise<Lojista> {
    const resposta = await request(app.getHttpServer())
      .post('/api/autenticacao/cadastro')
      .send({
        nome: `Dono ${prefixo}`,
        email: `${prefixo}@exemplo.com`,
        senha: 'senha-forte-123',
        nomeLoja: `Lanche ${prefixo}`,
        slug: `lanche-${prefixo}`,
      })
      .expect(201);
    const sessao = sessaoLojistaSchema.parse(resposta.body);
    return { token: sessao.tokenAcesso, lojaId: sessao.loja.id };
  }

  const obter = (token?: string) => {
    const requisicao = request(app.getHttpServer()).get('/api/painel/loja');
    return token === undefined
      ? requisicao
      : requisicao.set('Authorization', `Bearer ${token}`);
  };
  const atualizar = (caminho: string, token: string, corpo: object) =>
    request(app.getHttpServer())
      .put(`/api/painel/loja/${caminho}`)
      .set('Authorization', `Bearer ${token}`)
      .send(corpo);

  function lojaDa(resposta: request.Response): LojaPainel {
    expect(resposta.status).toBe(200);
    return lojaPainelSchema.parse(resposta.body);
  }

  function erroDa(resposta: request.Response, status: number, codigo: string) {
    expect(resposta.status).toBe(status);
    const erro = respostaErroSchema.parse(resposta.body);
    expect(erro.codigo).toBe(codigo);
    return erro;
  }

  beforeAll(async () => {
    app = await subirAplicacao();
  });

  beforeEach(async () => {
    for (const nome of [MODELO_LOJAS, MODELO_USUARIOS, MODELO_SESSOES]) {
      const modelo = app.get<Model<unknown>>(getModelToken(nome), {
        strict: false,
      });
      await modelo.init();
      await modelo.deleteMany({});
    }
    ana = await cadastrar('ana');
    beto = await cadastrar('beto');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /api/painel/loja', () => {
    it('devolve a loja da sessão, recém-criada: cor padrão, sem logo, telefone nem endereço, semana vazia', async () => {
      expect(lojaDa(await obter(ana.token))).toEqual({
        id: ana.lojaId,
        nome: 'Lanche ana',
        slug: 'lanche-ana',
        logoUrl: null,
        corPrincipal: '#C2410C',
        telefone: null,
        endereco: null,
        horarios: SEMANA_VAZIA,
      });
    });

    it('responde 401 NAO_AUTENTICADO sem token de acesso', async () => {
      erroDa(await obter(), 401, 'NAO_AUTENTICADO');
    });

    it('responde 403 ACESSO_NEGADO para o Super Admin', async () => {
      const { jwtSegredo } = lerConfiguracao(process.env);
      const token = assinarToken(
        { sub: 'aaaaaaaaaaaaaaaaaaaaaaaa', papel: 'super_admin' },
        { segredo: jwtSegredo, iat: Math.floor(Date.now() / 1000) },
      );

      erroDa(await obter(token), 403, 'ACESSO_NEGADO');
    });
  });

  describe('PUT /api/painel/loja/dados', () => {
    it('substitui nome, telefone e endereço e devolve a loja inteira, com o mesmo slug', async () => {
      const loja = lojaDa(await atualizar('dados', ana.token, DADOS));

      expect(loja).toEqual({
        ...lojaDa(await obter(ana.token)),
        ...DADOS,
        slug: 'lanche-ana',
      });
      expect(loja.endereco).toEqual(DADOS.endereco);
    });

    it('usa só o tenant do token: tenantId, id e slug no corpo são ignorados', async () => {
      lojaDa(
        await atualizar('dados', ana.token, {
          ...DADOS,
          tenantId: beto.lojaId,
          id: beto.lojaId,
          slug: 'outro-slug',
        }),
      );

      expect(lojaDa(await obter(ana.token))).toMatchObject({
        nome: DADOS.nome,
        slug: 'lanche-ana',
      });
      expect(lojaDa(await obter(beto.token))).toMatchObject({
        nome: 'Lanche beto',
        telefone: null,
        endereco: null,
      });
    });

    it('responde 400 VALIDACAO com o campo do problema', async () => {
      const erro = erroDa(
        await atualizar('dados', ana.token, { ...DADOS, telefone: '123' }),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'telefone',
      ]);
    });

    it('responde 401 NAO_AUTENTICADO sem token de acesso', async () => {
      erroDa(
        await request(app.getHttpServer())
          .put('/api/painel/loja/dados')
          .send(DADOS),
        401,
        'NAO_AUTENTICADO',
      );
    });
  });

  describe('PUT /api/painel/loja/horarios', () => {
    it('substitui a semana inteira, com faixa que atravessa a meia-noite e loja 24 horas', async () => {
      const horarios: HorariosSemana = {
        ...SEMANA_VAZIA,
        sexta: [
          { abertura: '11:00', fechamento: '14:00' },
          { abertura: '18:00', fechamento: '02:00' },
        ],
        sabado: [{ abertura: '02:00', fechamento: '05:00' }],
        domingo: [
          { abertura: '00:00', fechamento: '12:00' },
          { abertura: '12:00', fechamento: '00:00' },
        ],
      };

      const loja = lojaDa(await atualizar('horarios', ana.token, { horarios }));

      expect(loja.horarios).toEqual(horarios);
      expect(lojaDa(await obter(ana.token)).horarios).toEqual(horarios);
      expect(lojaDa(await obter(beto.token)).horarios).toEqual(SEMANA_VAZIA);
    });

    it('responde 422 HORARIOS_SOBREPOSTOS no mesmo dia, um detalhe por faixa, e não grava', async () => {
      const erro = erroDa(
        await atualizar('horarios', ana.token, {
          horarios: {
            ...SEMANA_VAZIA,
            sexta: [
              { abertura: '11:00', fechamento: '15:00' },
              { abertura: '18:00', fechamento: '22:00' },
              { abertura: '14:00', fechamento: '16:00' },
            ],
          },
        }),
        422,
        'HORARIOS_SOBREPOSTOS',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'horarios.sexta.0',
        'horarios.sexta.2',
      ]);
      expect(lojaDa(await obter(ana.token)).horarios).toEqual(SEMANA_VAZIA);
    });

    it('responde 422 HORARIOS_SOBREPOSTOS com a faixa de sábado que atravessa a meia-noite contra domingo', async () => {
      const erro = erroDa(
        await atualizar('horarios', ana.token, {
          horarios: {
            ...SEMANA_VAZIA,
            sabado: [{ abertura: '20:00', fechamento: '03:00' }],
            domingo: [{ abertura: '02:00', fechamento: '04:00' }],
          },
        }),
        422,
        'HORARIOS_SOBREPOSTOS',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'horarios.domingo.0',
        'horarios.sabado.0',
      ]);
    });

    it('responde 400 VALIDACAO para abertura igual ao fechamento', async () => {
      const erro = erroDa(
        await atualizar('horarios', ana.token, {
          horarios: {
            ...SEMANA_VAZIA,
            sexta: [{ abertura: '18:00', fechamento: '18:00' }],
          },
        }),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'horarios.sexta.0.fechamento',
      ]);
    });
  });

  describe('PUT /api/painel/loja/cor-principal', () => {
    it('troca a cor principal e devolve a loja inteira', async () => {
      const loja = lojaDa(
        await atualizar('cor-principal', ana.token, {
          corPrincipal: '#1D4ED8',
        }),
      );

      expect(loja).toEqual({
        ...lojaDa(await obter(ana.token)),
        corPrincipal: '#1D4ED8',
      });
      expect(lojaDa(await obter(beto.token)).corPrincipal).toBe('#C2410C');
    });

    it('responde 400 VALIDACAO para cor fora do formato #RRGGBB', async () => {
      const erro = erroDa(
        await atualizar('cor-principal', ana.token, { corPrincipal: 'azul' }),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'corPrincipal',
      ]);
    });
  });
});
