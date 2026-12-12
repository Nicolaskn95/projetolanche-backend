import {
  bairrosAtendidosSchema,
  consultaCepSchema,
} from '../../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { EntregaPublica } from '../../../../../../src/modulos/entregas/aplicacao/casos-de-uso/entrega-publica.caso-de-uso';
import { dadosZonaEntrega } from '../../../../../../src/modulos/entregas/dominio/zona-entrega';
import { ConfiguracaoEntregaLojaMemoria } from '../../../../../apoio/configuracao-entrega-loja.memoria';
import { ConsultaCepMemoria } from '../../../../../apoio/consulta-cep.memoria';
import { RepositorioZonasEntregaMemoria } from '../../../../../apoio/repositorio-zonas-entrega.memoria';
import { ResolucaoTenantMemoria } from '../../../../../apoio/resolucao-tenant.memoria';

const CENTRO_SANTOS = {
  cep: '11010000',
  logradouro: 'Rua XV de Novembro',
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
} as const;

describe('EntregaPublica (bairros atendidos e consulta de CEP do cliente, RF11 e RF16)', () => {
  let lojas: ResolucaoTenantMemoria;
  let zonas: RepositorioZonasEntregaMemoria;
  let ceps: ConsultaCepMemoria;
  let configuracao: ConfiguracaoEntregaLojaMemoria;
  let entrega: EntregaPublica;

  beforeEach(() => {
    lojas = new ResolucaoTenantMemoria();
    zonas = new RepositorioZonasEntregaMemoria();
    ceps = new ConsultaCepMemoria();
    ceps.cadastrar(CENTRO_SANTOS);
    configuracao = new ConfiguracaoEntregaLojaMemoria();
    entrega = new EntregaPublica(lojas, zonas, ceps, configuracao);
  });

  function zona(slug: string, cidade: string, bairro: string, taxa: number) {
    return zonas.inserir(
      lojas.cadastrar(slug, slug === 'ana' ? 'a'.repeat(24) : 'b'.repeat(24)),
      dadosZonaEntrega({ cidade, bairro, taxa }),
    );
  }

  async function codigoDe(promessa: Promise<unknown>): Promise<string> {
    const erro: unknown = await promessa.then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(erro).toBeInstanceOf(ErroAplicacao);
    return (erro as ErroAplicacao).codigo;
  }

  describe('listarBairros', () => {
    it('só os bairros da loja do slug, com a taxa, por cidade e bairro', async () => {
      const centro = await zona('ana', 'Santos', 'Centro', 500);
      const boqueirao = await zona('ana', 'Santos', 'Boqueirão', 0);
      await zona('beto', 'Santos', 'Gonzaga', 700);

      const lista = await entrega.listarBairros('ana');

      expect(bairrosAtendidosSchema.parse(lista)).toEqual({
        bairros: [boqueirao, centro],
      });
    });

    it('loja sem zona: lista vazia', async () => {
      lojas.cadastrar('ana', 'a'.repeat(24));
      expect(await entrega.listarBairros('ana')).toEqual({ bairros: [] });
    });

    it('slug sem loja: LOJA_NAO_ENCONTRADA', async () => {
      expect(await codigoDe(entrega.listarBairros('ninguem'))).toBe(
        'LOJA_NAO_ENCONTRADA',
      );
    });
  });

  describe('consultarCep', () => {
    it('bairro do CEP é zona da loja: atendido com a taxa da zona (RF11)', async () => {
      const centro = await zona('ana', 'santos', '  CENTRO ', 450);

      const consulta = await entrega.consultarCep('ana', CENTRO_SANTOS.cep);

      expect(consultaCepSchema.parse(consulta)).toEqual({
        situacao: 'atendido',
        endereco: CENTRO_SANTOS,
        zona: centro,
      });
    });

    it('bairro da zona de outra loja: nao_atendido (RF20, RNF01)', async () => {
      await zona('beto', 'Santos', 'Centro', 450);
      lojas.cadastrar('ana', 'a'.repeat(24));

      expect(await entrega.consultarCep('ana', CENTRO_SANTOS.cep)).toEqual({
        situacao: 'nao_atendido',
      });
    });

    it('mesmo bairro em outra cidade: nao_atendido', async () => {
      await zona('ana', 'São Vicente', 'Centro', 450);

      expect(await entrega.consultarCep('ana', CENTRO_SANTOS.cep)).toEqual({
        situacao: 'nao_atendido',
      });
    });

    it('CEP sem bairro, desconhecido ou ViaCEP fora do ar: escolher_bairro (RF16)', async () => {
      await zona('ana', 'Santos', 'Centro', 450);

      expect(await entrega.consultarCep('ana', '99999999')).toEqual({
        situacao: 'escolher_bairro',
      });
    });

    it('a taxa é lida a cada consulta: alterar a zona muda a resposta seguinte (RF11)', async () => {
      const centro = await zona('ana', 'Santos', 'Centro', 450);
      await zonas.substituir(
        lojas.cadastrar('ana', 'a'.repeat(24)),
        centro.id,
        dadosZonaEntrega({ cidade: 'Santos', bairro: 'Centro', taxa: 900 }),
      );

      const consulta = await entrega.consultarCep('ana', CENTRO_SANTOS.cep);

      expect(consulta).toEqual(
        expect.objectContaining({ zona: { ...centro, taxa: 900 } }),
      );
    });

    it('slug sem loja: LOJA_NAO_ENCONTRADA, sem consultar o CEP', async () => {
      expect(
        await codigoDe(entrega.consultarCep('ninguem', CENTRO_SANTOS.cep)),
      ).toBe('LOJA_NAO_ENCONTRADA');
      expect(ceps.consultados).toEqual([]);
    });
  });

  describe('com a loja no modo raio (p14)', () => {
    beforeEach(async () => {
      await zona('ana', 'Santos', 'Centro', 500);
      configuracao.registrar(lojas.cadastrar('ana', 'a'.repeat(24)), {
        modoEntrega: 'raio',
      });
    });

    it('listarBairros responde MODO_ENTREGA_DIFERENTE, mesmo com zonas guardadas', async () => {
      expect(await codigoDe(entrega.listarBairros('ana'))).toBe(
        'MODO_ENTREGA_DIFERENTE',
      );
    });

    it('consultarCep responde MODO_ENTREGA_DIFERENTE', async () => {
      expect(await codigoDe(entrega.consultarCep('ana', '11010000'))).toBe(
        'MODO_ENTREGA_DIFERENTE',
      );
    });

    it('a loja de outro slug, no modo bairro, segue respondendo (RNF01)', async () => {
      configuracao.registrar(lojas.cadastrar('beto', 'b'.repeat(24)));
      expect(await entrega.listarBairros('beto')).toEqual({ bairros: [] });
    });
  });
});
