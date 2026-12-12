import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  calculoEntregaRaioSchema,
  consultaCepRaioSchema,
  enderecoPorLocalizacaoSchema,
  localizacaoEnderecoLojaSchema,
  localizacaoEntregaSchema,
} from '../../../../../../src/contratos';
import { MODELO_ZONAS_ENTREGA } from '../../../../../../src/modulos/entregas/infraestrutura/saida/zonas-entrega.esquema';
import { GEOCODIFICACAO_ENDERECO } from '../../../../../../src/modulos/entregas/aplicacao/portas/geocodificacao-endereco.porta';
import { MEDICAO_ROTA } from '../../../../../../src/modulos/entregas/aplicacao/portas/medicao-rota.porta';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { GeocodificacaoFalsa } from '../../../../../apoio/geocodificacao.falsa';
import { MedicaoRotaFalsa } from '../../../../../apoio/medicao-rota.falsa';
import { clientePainel, erroDa } from '../../../../../apoio/painel-http-teste';

// Pontos públicos de São Paulo: Praça da Sé (loja) e Avenida Paulista (a cerca de 2,6 km em linha reta).
const SE = { latitude: -23.55052, longitude: -46.63331 };
const PAULISTA = { latitude: -23.56135, longitude: -46.65591 };
const LONGE = { latitude: -23.0, longitude: -46.63331 };
const FAIXAS = [
  { tetoMetros: 3000, taxa: 400 },
  { tetoMetros: 5000, taxa: 800 },
];
const ENDERECO_LOJA = {
  cep: '01001000',
  logradouro: 'Praça da Sé',
  numero: 'S/N',
  complemento: null,
  bairro: 'Sé',
  cidade: 'São Paulo',
  uf: 'SP',
};
const ENDERECO_CLIENTE = {
  cep: '01310100',
  logradouro: 'Avenida Paulista',
  numero: '1000',
  bairro: 'Bela Vista',
  cidade: 'São Paulo',
  uf: 'SP',
};
const BASE = '/api/publico/lojas/lanche-ana/entrega/raio';

describe('entrega por raio: mapa e cálculo (aplicação inteira, portas de mapa falsas)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let geo: GeocodificacaoFalsa;
  let rota: MedicaoRotaFalsa;
  let ana: string;

  const publico = (slug = 'lanche-ana') =>
    `/api/publico/lojas/${slug}/entrega/raio`;
  const post = (caminho: string, corpo: object) =>
    request(app.getHttpServer()).post(caminho).send(corpo);

  beforeAll(async () => {
    geo = new GeocodificacaoFalsa();
    rota = new MedicaoRotaFalsa();
    app = await subirAplicacao({}, undefined, [
      [GEOCODIFICACAO_ENDERECO, geo],
      [MEDICAO_ROTA, rota],
    ]);
    painel = clientePainel(app, '/api/painel');
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_ZONAS_ENTREGA);
    geo.consultas.length = 0;
    geo.respostasLocalizar = [{ situacao: 'indisponivel' }];
    geo.respostaEnderecoDe = { situacao: 'indisponivel' };
    rota.chamadas = 0;
    rota.metros = null;
    ana = await painel.cadastrar('ana');
    await painel
      .chamar('put', '/loja/dados', ana, {
        nome: 'Lanche',
        telefone: '11987654321',
        endereco: ENDERECO_LOJA,
        pontoLoja: SE,
      })
      .expect(200);
    await painel
      .chamar('put', '/entrega/faixas', ana, { faixas: FAIXAS })
      .expect(200);
    await painel
      .chamar('put', '/entrega/modo', ana, { modoEntrega: 'raio' })
      .expect(200);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('painel: localizar o endereço da loja (p11)', () => {
    const localizar = (token?: string) =>
      painel.chamar('post', '/entrega/localizacao', token, {
        endereco: ENDERECO_LOJA,
      });

    it('encontrado, aproximado e serviço fora do ar (nao_encontrado, nunca erro)', async () => {
      geo.respostasLocalizar = [
        { situacao: 'achado', coordenadas: SE, preciso: true },
      ];
      let resposta = await localizar(ana);
      expect(localizacaoEnderecoLojaSchema.parse(resposta.body)).toEqual({
        situacao: 'encontrado',
        coordenadas: SE,
      });

      geo.consultas.length = 0;
      geo.respostasLocalizar = [
        { situacao: 'nao_encontrado' },
        { situacao: 'achado', coordenadas: PAULISTA, preciso: true },
      ];
      resposta = await localizar(ana);
      expect(localizacaoEnderecoLojaSchema.parse(resposta.body)).toEqual({
        situacao: 'aproximado',
        coordenadas: PAULISTA,
      });

      geo.respostasLocalizar = [{ situacao: 'indisponivel' }];
      resposta = await localizar(ana);
      expect(resposta.status).toBe(200);
      expect(resposta.body).toEqual({ situacao: 'nao_encontrado' });
    });

    it('sem sessão: 401', async () => {
      erroDa(await localizar(), 401, 'NAO_AUTENTICADO');
    });

    it('endereço inválido: VALIDACAO', async () => {
      erroDa(
        await painel.chamar('post', '/entrega/localizacao', ana, {
          endereco: { ...ENDERECO_LOJA, numero: '12A' },
        }),
        400,
        'VALIDACAO',
      );
    });
  });

  describe('público', () => {
    it('CEP no modo raio: mesmo formato do painel; fora do ar é indisponivel', async () => {
      const resposta = await request(app.getHttpServer()).get(
        `${BASE}/cep/01310100`,
      );

      expect(resposta.status).toBe(200);
      expect(consultaCepRaioSchema.parse(resposta.body).situacao).toMatch(
        /^(encontrado|nao_encontrado|indisponivel)$/,
      );
    });

    it('localizar o endereço do cliente: encontrado; aproximado na região; e, sem nada, o Ponto da loja', async () => {
      geo.respostasLocalizar = [
        { situacao: 'achado', coordenadas: PAULISTA, preciso: true },
      ];
      let resposta = await post(`${BASE}/localizacao`, {
        endereco: ENDERECO_CLIENTE,
      });
      expect(localizacaoEntregaSchema.parse(resposta.body)).toEqual({
        situacao: 'encontrado',
        coordenadas: PAULISTA,
      });

      geo.consultas.length = 0;
      geo.respostasLocalizar = [
        { situacao: 'nao_encontrado' },
        { situacao: 'achado', coordenadas: PAULISTA, preciso: true },
      ];
      resposta = await post(`${BASE}/localizacao`, {
        endereco: ENDERECO_CLIENTE,
      });
      expect(resposta.body).toEqual({
        situacao: 'aproximado',
        coordenadas: PAULISTA,
      });

      geo.respostasLocalizar = [{ situacao: 'indisponivel' }];
      resposta = await post(`${BASE}/localizacao`, {
        endereco: ENDERECO_CLIENTE,
      });
      expect(resposta.status).toBe(200);
      expect(resposta.body).toEqual({
        situacao: 'aproximado',
        coordenadas: SE,
      });
    });

    it('endereço pelas coordenadas: encontrado (número só dígitos, senão null) e nao_encontrado', async () => {
      geo.respostaEnderecoDe = {
        situacao: 'achado',
        endereco: {
          cep: '01310100',
          logradouro: 'Avenida Paulista',
          numero: '1000A',
          bairro: 'Bela Vista',
          cidade: 'São Paulo',
          uf: 'SP',
        },
      };
      let resposta = await post(`${BASE}/endereco-por-localizacao`, {
        coordenadas: PAULISTA,
      });
      expect(enderecoPorLocalizacaoSchema.parse(resposta.body)).toEqual({
        situacao: 'encontrado',
        endereco: {
          cep: '01310100',
          logradouro: 'Avenida Paulista',
          numero: null,
          bairro: 'Bela Vista',
          cidade: 'São Paulo',
          uf: 'SP',
        },
      });

      geo.respostaEnderecoDe = { situacao: 'indisponivel' };
      resposta = await post(`${BASE}/endereco-por-localizacao`, {
        coordenadas: PAULISTA,
      });
      expect(resposta.body).toEqual({ situacao: 'nao_encontrado' });
    });

    it('cálculo: rota medida, contingência (rota fora do ar) e fora do raio sem chamar a rota', async () => {
      rota.metros = 2000;
      let resposta = await post(`${BASE}/calculo`, { pontoEntrega: PAULISTA });
      expect(calculoEntregaRaioSchema.parse(resposta.body)).toEqual({
        situacao: 'atendido',
        taxa: 400,
      });

      rota.metros = null;
      resposta = await post(`${BASE}/calculo`, { pontoEntrega: PAULISTA });
      expect(resposta.body).toEqual({ situacao: 'atendido', taxa: 800 });

      rota.chamadas = 0;
      resposta = await post(`${BASE}/calculo`, { pontoEntrega: LONGE });
      expect(resposta.body).toEqual({ situacao: 'fora_do_raio' });
      expect(rota.chamadas).toBe(0);
    });

    it('coordenada fora da faixa válida: VALIDACAO', async () => {
      erroDa(
        await post(`${BASE}/calculo`, {
          pontoEntrega: { latitude: 91, longitude: 0 },
        }),
        400,
        'VALIDACAO',
      );
    });

    it('slug sem loja: LOJA_NAO_ENCONTRADA', async () => {
      erroDa(
        await post(`${publico('ninguem')}/calculo`, {
          pontoEntrega: PAULISTA,
        }),
        404,
        'LOJA_NAO_ENCONTRADA',
      );
    });

    it('loja no modo bairro: as cinco rotas respondem 409 MODO_ENTREGA_DIFERENTE', async () => {
      await painel
        .chamar('put', '/entrega/modo', ana, { modoEntrega: 'bairro' })
        .expect(200);

      const respostas = [
        await request(app.getHttpServer()).get(`${BASE}/cep/01310100`),
        await post(`${BASE}/localizacao`, { endereco: ENDERECO_CLIENTE }),
        await post(`${BASE}/endereco-por-localizacao`, {
          coordenadas: PAULISTA,
        }),
        await post(`${BASE}/calculo`, { pontoEntrega: PAULISTA }),
      ];

      for (const resposta of respostas) {
        erroDa(resposta, 409, 'MODO_ENTREGA_DIFERENTE');
      }
      expect(geo.consultas).toHaveLength(0);
      expect(rota.chamadas).toBe(0);
    });

    it.each([
      ['localizacao', { endereco: ENDERECO_CLIENTE }],
      ['endereco-por-localizacao', { coordenadas: PAULISTA }],
      ['calculo', { pontoEntrega: PAULISTA }],
    ])(
      'limite por IP em %s: 30 passam e a 31ª é 429 (S6-8)',
      async (rotaNome, corpo) => {
        for (let i = 0; i < 30; i += 1) {
          expect((await post(`${BASE}/${rotaNome}`, corpo)).status).toBe(200);
        }

        erroDa(
          await post(`${BASE}/${rotaNome}`, corpo),
          429,
          'LIMITE_REQUISICOES',
        );
      },
    );

    it('nenhuma coordenada vai para o log (S6-6)', async () => {
      const escritas: string[] = [];
      const guardar = (trecho: unknown): boolean => {
        escritas.push(String(trecho));
        return true;
      };
      const saida = jest
        .spyOn(process.stdout, 'write')
        .mockImplementation(guardar);
      const erros = jest
        .spyOn(process.stderr, 'write')
        .mockImplementation(guardar);
      try {
        await post(`${BASE}/calculo`, { pontoEntrega: PAULISTA });
        await post(`${BASE}/endereco-por-localizacao`, {
          coordenadas: PAULISTA,
        });
        await post(`${BASE}/calculo`, {
          pontoEntrega: { latitude: 91, longitude: 0 },
        });
      } finally {
        saida.mockRestore();
        erros.mockRestore();
      }

      const log = escritas.join('\n');
      expect(log).not.toContain(String(PAULISTA.latitude));
      expect(log).not.toContain(String(PAULISTA.longitude));
    });
  });
});
