import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  CONFIGURACAO_PIX_PADRAO,
  configuracaoPixPlataformaSchema,
  rotaConcluirConexaoProvedorPix,
  rotaDesconectarProvedorPix,
  rotaIniciarConexaoProvedorPix,
  rotaObterConfiguracaoPix,
  rotaObterPixPlataforma,
  rotaSalvarConfiguracaoPix,
  type DefinicaoRota,
} from '../../../../../../src/contratos';
import {
  lerConfiguracao,
  type Configuracao,
} from '../../../../../../src/compartilhado/configuracao/configuracao';
import { MODELO_LOJAS } from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { MODELO_CONFIGURACOES_PLATAFORMA } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/configuracoes-plataforma.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { subirMercadoPagoSimulado } from '../../../../../apoio/mercado-pago-simulado';
import {
  clientePainel,
  erroDa,
  tokenSuperAdmin,
} from '../../../../../apoio/painel-http-teste';

type Simulado = Awaited<ReturnType<typeof subirMercadoPagoSimulado>>;

const DESLIGADO = { ativo: false, provedor: 'mercado_pago' };
const LIGADO = { ativo: true, provedor: 'mercado_pago' };
const ESTADO_QUALQUER = 'A'.repeat(43);

describe('PIX definido pelo Super Admin (aplicação inteira, MongoDB e Mercado Pago simulado; seção 11.40)', () => {
  let app: INestApplication<App>;
  let simulado: Simulado;
  let painel: ReturnType<typeof clientePainel>;
  let admin: string;
  let lojista: string;

  const chamar = (
    rota: DefinicaoRota,
    token?: string,
    corpo?: object,
  ): request.Test => {
    let requisicao = request(app.getHttpServer())[
      rota.metodo.toLowerCase() as 'get'
    ](rota.caminho);
    if (token !== undefined) {
      requisicao = requisicao.set('Authorization', `Bearer ${token}`);
    }
    return corpo === undefined ? requisicao : requisicao.send(corpo);
  };
  const salvar = (corpo: object, token = admin) =>
    chamar(rotaSalvarConfiguracaoPix, token, corpo);
  const configuracoes = () =>
    app.get<Model<object>>(getModelToken(MODELO_CONFIGURACOES_PLATAFORMA), {
      strict: false,
    });
  const lojas = () =>
    app.get<Model<{ provedorPix: object | null; situacao: string }>>(
      getModelToken(MODELO_LOJAS),
      { strict: false },
    );
  const chamadasAoProvedor = () =>
    simulado.recebidas.filter(({ caminho }) => caminho === '/oauth/token');

  beforeAll(async () => {
    simulado = await subirMercadoPagoSimulado();
    const base = lerConfiguracao(process.env);
    const configuracao: Configuracao = {
      ...base,
      mercadoPago: { ...base.mercadoPago, urlApi: simulado.url },
    };
    app = await subirAplicacao(configuracao);
    painel = clientePainel(app);
    admin = tokenSuperAdmin();
  });

  beforeEach(async () => {
    await painel.limpar();
    await configuracoes().init();
    await configuracoes().deleteMany({});
    simulado.limpar();
    lojista = await painel.cadastrar('pixplat');
  });

  afterAll(async () => {
    await configuracoes().deleteMany({});
    await app.close();
    await simulado.fechar();
  });

  describe('acesso (RNF08)', () => {
    const rotasDoAdmin: [string, DefinicaoRota, object | undefined][] = [
      ['GET', rotaObterConfiguracaoPix, undefined],
      ['PUT', rotaSalvarConfiguracaoPix, LIGADO],
    ];

    it.each(rotasDoAdmin)(
      '%s /api/admin/configuracao-pix responde NAO_AUTENTICADO sem token',
      async (_metodo, rota, corpo) => {
        erroDa(await chamar(rota, undefined, corpo), 401, 'NAO_AUTENTICADO');
      },
    );

    it.each(rotasDoAdmin)(
      '%s /api/admin/configuracao-pix responde ACESSO_NEGADO com token de lojista',
      async (_metodo, rota, corpo) => {
        erroDa(await chamar(rota, lojista, corpo), 403, 'ACESSO_NEGADO');
      },
    );

    it('a rota do painel recusa o Super Admin e quem não se autenticou', async () => {
      erroDa(await chamar(rotaObterPixPlataforma, admin), 403, 'ACESSO_NEGADO');
      erroDa(await chamar(rotaObterPixPlataforma), 401, 'NAO_AUTENTICADO');
    });
  });

  describe('GET e PUT /api/admin/configuracao-pix', () => {
    it('sem definição gravada devolve CONFIGURACAO_PIX_PADRAO', async () => {
      const resposta = await chamar(rotaObterConfiguracaoPix, admin);

      expect(resposta.status).toBe(200);
      expect(configuracaoPixPlataformaSchema.parse(resposta.body)).toEqual(
        CONFIGURACAO_PIX_PADRAO,
      );
    });

    it('grava no documento único da chave pix, sem tenantId, e a leitura seguinte traz o valor; repetir responde 200', async () => {
      expect((await salvar(DESLIGADO)).body).toEqual(DESLIGADO);
      expect((await salvar(DESLIGADO)).status).toBe(200);

      expect((await chamar(rotaObterConfiguracaoPix, admin)).body).toEqual(
        DESLIGADO,
      );
      const documentos = await configuracoes().find().lean();
      expect(documentos).toHaveLength(1);
      expect(documentos[0]).toMatchObject({ chave: 'pix', ...DESLIGADO });
      expect(documentos[0]).not.toHaveProperty('tenantId');
    });

    it('VALIDACAO: corpo sem ativo ou com provedor desconhecido, e nada é gravado', async () => {
      erroDa(await salvar({ provedor: 'mercado_pago' }), 400, 'VALIDACAO');
      erroDa(
        await salvar({ ativo: true, provedor: 'outro' }),
        400,
        'VALIDACAO',
      );
      expect(await configuracoes().countDocuments()).toBe(0);
    });
  });

  describe('GET /api/painel/provedor-pix/plataforma', () => {
    it('responde ao lojista com a definição, padrão e depois de gravada', async () => {
      expect((await chamar(rotaObterPixPlataforma, lojista)).body).toEqual(
        CONFIGURACAO_PIX_PADRAO,
      );

      await salvar(DESLIGADO);

      expect((await chamar(rotaObterPixPlataforma, lojista)).body).toEqual(
        DESLIGADO,
      );
    });

    it('responde também com a loja bloqueada (painel somente leitura)', async () => {
      await lojas().updateMany({}, { situacao: 'bloqueada' });

      expect((await chamar(rotaObterPixPlataforma, lojista)).status).toBe(200);
    });
  });

  describe('conexão com o PIX desligado (E6-11 (a))', () => {
    beforeEach(async () => {
      await salvar(DESLIGADO);
    });

    it('iniciar e concluir respondem PIX_DESATIVADO_PLATAFORMA (409) sem chamar o provedor e sem gravar na loja', async () => {
      erroDa(
        await chamar(rotaIniciarConexaoProvedorPix, lojista),
        409,
        'PIX_DESATIVADO_PLATAFORMA',
      );
      erroDa(
        await chamar(rotaConcluirConexaoProvedorPix, lojista, {
          codigo: 'c',
          estado: ESTADO_QUALQUER,
        }),
        409,
        'PIX_DESATIVADO_PLATAFORMA',
      );

      expect(simulado.recebidas).toEqual([]);
      expect(chamadasAoProvedor()).toEqual([]);
      expect((await lojas().findOne().lean())?.provedorPix).toBeNull();
    });

    it('religar volta a permitir iniciar a conexão', async () => {
      await salvar(LIGADO);

      expect(
        (await chamar(rotaIniciarConexaoProvedorPix, lojista)).status,
      ).toBe(200);
    });

    it('desconectar continua permitido, com a regra da E3-6', async () => {
      await lojas().updateMany(
        {},
        { provedorPix: { provedor: 'mercado_pago' } },
      );

      const resposta = await chamar(rotaDesconectarProvedorPix, lojista);

      expect(resposta.status).toBe(204);
      expect((await lojas().findOne().lean())?.provedorPix).toBeNull();
    });
  });
});
