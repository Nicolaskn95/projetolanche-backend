import {
  consultaCepRaioSchema,
  enderecoPorLocalizacaoSchema,
  localizacaoEntregaSchema,
} from '../../../../../../src/contratos';
import { EntregaRaioPublica } from '../../../../../../src/modulos/entregas/aplicacao/casos-de-uso/entrega-raio-publica.caso-de-uso';
import { ConfiguracaoEntregaLojaMemoria } from '../../../../../apoio/configuracao-entrega-loja.memoria';
import { ConsultaCepMemoria } from '../../../../../apoio/consulta-cep.memoria';
import { GeocodificacaoFalsa } from '../../../../../apoio/geocodificacao.falsa';
import { ResolucaoTenantMemoria } from '../../../../../apoio/resolucao-tenant.memoria';

const ENDERECO = {
  cep: '01001000',
  logradouro: 'Praça da Sé',
  numero: 'S/N',
  bairro: 'Sé',
  cidade: 'São Paulo',
  uf: 'SP',
} as const;
const PONTO_LOJA = { latitude: -23.55052, longitude: -46.63331 };
const ACHADO = { latitude: -23.5, longitude: -46.6 };

describe('EntregaRaioPublica (mapa do cliente no modo raio: RF16; p2, p5, p6, S6-4, S6-14)', () => {
  let lojas: ResolucaoTenantMemoria;
  let configuracao: ConfiguracaoEntregaLojaMemoria;
  let ceps: ConsultaCepMemoria;
  let geo: GeocodificacaoFalsa;
  let entrega: EntregaRaioPublica;

  beforeEach(() => {
    lojas = new ResolucaoTenantMemoria();
    configuracao = new ConfiguracaoEntregaLojaMemoria();
    ceps = new ConsultaCepMemoria();
    geo = new GeocodificacaoFalsa();
    entrega = new EntregaRaioPublica(lojas, configuracao, ceps, geo);
    configuracao.registrar(lojas.cadastrar('ana', 'a'.repeat(24)), {
      modoEntrega: 'raio',
      pontoLoja: PONTO_LOJA,
      faixas: [{ tetoMetros: 3000, taxa: 400 }],
    });
    configuracao.registrar(lojas.cadastrar('beto', 'b'.repeat(24)));
  });

  describe('consultarCep', () => {
    it('devolve só o endereço do CEP, sem dizer se há entrega', async () => {
      ceps.cadastrar({
        cep: '11010000',
        logradouro: 'Rua XV de Novembro',
        bairro: 'Centro',
        cidade: 'Santos',
        uf: 'SP',
      });

      const resposta = await entrega.consultarCep('ana', '11010000');

      expect(consultaCepRaioSchema.parse(resposta)).toEqual({
        situacao: 'encontrado',
        endereco: {
          cep: '11010000',
          logradouro: 'Rua XV de Novembro',
          bairro: 'Centro',
          cidade: 'Santos',
          uf: 'SP',
        },
      });
    });

    it('CEP sem bairro: bairro null; desconhecido: nao_encontrado; fora do ar: indisponivel', async () => {
      ceps.responder('11900000', {
        situacao: 'sem_bairro',
        endereco: {
          cep: '11900000',
          logradouro: null,
          cidade: 'Iguape',
          uf: 'SP',
        },
      });
      ceps.responder('22222222', { situacao: 'indisponivel' });

      expect(await entrega.consultarCep('ana', '11900000')).toMatchObject({
        situacao: 'encontrado',
        endereco: { bairro: null },
      });
      expect(await entrega.consultarCep('ana', '99999999')).toEqual({
        situacao: 'nao_encontrado',
      });
      expect(await entrega.consultarCep('ana', '22222222')).toEqual({
        situacao: 'indisponivel',
      });
    });
  });

  describe('localizar (p6)', () => {
    it('endereço achado com precisão: encontrado', async () => {
      geo.respostasLocalizar = [
        { situacao: 'achado', coordenadas: ACHADO, preciso: true },
      ];

      expect(
        localizacaoEntregaSchema.parse(
          await entrega.localizar('ana', ENDERECO),
        ),
      ).toEqual({ situacao: 'encontrado', coordenadas: ACHADO });
    });

    it('só a região achada: aproximado nela', async () => {
      geo.respostasLocalizar = [
        { situacao: 'nao_encontrado' },
        { situacao: 'achado', coordenadas: ACHADO, preciso: true },
      ];

      expect(await entrega.localizar('ana', ENDERECO)).toEqual({
        situacao: 'aproximado',
        coordenadas: ACHADO,
      });
    });

    it('nada achado ou serviço fora do ar: Ponto da loja, aproximado, sem erro', async () => {
      geo.respostasLocalizar = [{ situacao: 'nao_encontrado' }];
      expect(await entrega.localizar('ana', ENDERECO)).toEqual({
        situacao: 'aproximado',
        coordenadas: PONTO_LOJA,
      });

      geo.respostasLocalizar = [{ situacao: 'indisponivel' }];
      expect(await entrega.localizar('ana', ENDERECO)).toEqual({
        situacao: 'aproximado',
        coordenadas: PONTO_LOJA,
      });
    });
  });

  describe('enderecoPorLocalizacao (p5)', () => {
    it('endereço achado: devolve os campos para preencher a tela', async () => {
      geo.respostaEnderecoDe = {
        situacao: 'achado',
        endereco: {
          cep: '01001000',
          logradouro: 'Praça da Sé',
          numero: '12',
          bairro: 'Sé',
          cidade: 'São Paulo',
          uf: 'SP',
        },
      };

      const resposta = await entrega.enderecoPorLocalizacao('ana', ACHADO);

      expect(enderecoPorLocalizacaoSchema.parse(resposta)).toEqual({
        situacao: 'encontrado',
        endereco: {
          cep: '01001000',
          logradouro: 'Praça da Sé',
          numero: '12',
          bairro: 'Sé',
          cidade: 'São Paulo',
          uf: 'SP',
        },
      });
      expect(geo.pontosConsultados).toEqual([ACHADO]);
    });

    it('número fora do formato, CEP e UF inválidos e textos vazios viram null; espaços são aparados', async () => {
      geo.respostaEnderecoDe = {
        situacao: 'achado',
        endereco: {
          cep: '01001-000',
          logradouro: '   ',
          numero: '12A',
          bairro: null,
          cidade: ' São Paulo ',
          uf: 'XX',
        },
      };

      expect(await entrega.enderecoPorLocalizacao('ana', ACHADO)).toEqual({
        situacao: 'encontrado',
        endereco: {
          cep: null,
          logradouro: null,
          numero: null,
          bairro: null,
          cidade: 'São Paulo',
          uf: null,
        },
      });
    });

    it('número com 11 dígitos não cabe no contrato: null; com 10 passa', async () => {
      const com = (numero: string) => ({
        situacao: 'achado' as const,
        endereco: {
          cep: null,
          logradouro: null,
          numero,
          bairro: null,
          cidade: null,
          uf: null,
        },
      });
      geo.respostaEnderecoDe = com('12345678901');
      expect(await entrega.enderecoPorLocalizacao('ana', ACHADO)).toMatchObject(
        { endereco: { numero: null } },
      );
      geo.respostaEnderecoDe = com('1234567890');
      expect(await entrega.enderecoPorLocalizacao('ana', ACHADO)).toMatchObject(
        { endereco: { numero: '1234567890' } },
      );
    });

    it('nada achado ou serviço fora do ar: nao_encontrado', async () => {
      geo.respostaEnderecoDe = { situacao: 'nao_encontrado' };
      expect(await entrega.enderecoPorLocalizacao('ana', ACHADO)).toEqual({
        situacao: 'nao_encontrado',
      });
      geo.respostaEnderecoDe = { situacao: 'indisponivel' };
      expect(await entrega.enderecoPorLocalizacao('ana', ACHADO)).toEqual({
        situacao: 'nao_encontrado',
      });
    });
  });

  it('loja no modo bairro: MODO_ENTREGA_DIFERENTE nas três, sem consultar CEP nem mapa', async () => {
    const codigos = await Promise.all(
      [
        entrega.consultarCep('beto', '11010000'),
        entrega.localizar('beto', ENDERECO),
        entrega.enderecoPorLocalizacao('beto', ACHADO),
      ].map((chamada) =>
        chamada.then(
          () => 'sem erro',
          (erro: { codigo: string }) => erro.codigo,
        ),
      ),
    );

    expect(codigos).toEqual(Array(3).fill('MODO_ENTREGA_DIFERENTE'));
    expect(ceps.consultados).toHaveLength(0);
    expect(geo.consultas).toHaveLength(0);
    expect(geo.pontosConsultados).toHaveLength(0);
  });
});
