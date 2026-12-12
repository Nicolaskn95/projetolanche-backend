import { localizacaoEnderecoLojaSchema } from '../../../../../../src/contratos';
import { LocalizarEnderecoLoja } from '../../../../../../src/modulos/entregas/aplicacao/casos-de-uso/localizar-endereco-loja.caso-de-uso';
import { GeocodificacaoFalsa } from '../../../../../apoio/geocodificacao.falsa';

const ENDERECO = {
  cep: '01001000',
  logradouro: 'Praça da Sé',
  numero: 'S/N',
  bairro: 'Sé',
  cidade: 'São Paulo',
  uf: 'SP',
} as const;
const ACHADO = { latitude: -23.5, longitude: -46.6 };

describe('LocalizarEnderecoLoja (RF11, p11, S6-4)', () => {
  let geo: GeocodificacaoFalsa;
  let localizar: LocalizarEnderecoLoja;

  beforeEach(() => {
    geo = new GeocodificacaoFalsa();
    localizar = new LocalizarEnderecoLoja(geo);
  });

  it('achou o endereço completo com ponto preciso: encontrado', async () => {
    geo.respostasLocalizar = [
      { situacao: 'achado', coordenadas: ACHADO, preciso: true },
    ];

    const resposta = await localizar.localizar(ENDERECO);

    expect(localizacaoEnderecoLojaSchema.parse(resposta)).toEqual({
      situacao: 'encontrado',
      coordenadas: ACHADO,
    });
    expect(geo.consultas).toEqual([ENDERECO]);
  });

  it('o serviço achou só uma região no endereço completo: aproximado', async () => {
    geo.respostasLocalizar = [
      { situacao: 'achado', coordenadas: ACHADO, preciso: false },
    ];

    expect((await localizar.localizar(ENDERECO)).situacao).toBe('aproximado');
  });

  it('não achou o completo: tenta rua, CEP, bairro e cidade, em ordem, e para no primeiro achado (aproximado)', async () => {
    geo.respostasLocalizar = [
      { situacao: 'nao_encontrado' },
      { situacao: 'nao_encontrado' },
      { situacao: 'achado', coordenadas: ACHADO, preciso: true },
    ];

    const resposta = await localizar.localizar(ENDERECO);

    expect(resposta).toEqual({ situacao: 'aproximado', coordenadas: ACHADO });
    expect(geo.consultas).toEqual([
      ENDERECO,
      { logradouro: 'Praça da Sé', cidade: 'São Paulo', uf: 'SP' },
      { cep: '01001000' },
    ]);
  });

  it('nada achado em nenhuma tentativa: nao_encontrado, depois das cinco', async () => {
    geo.respostasLocalizar = [{ situacao: 'nao_encontrado' }];

    expect(await localizar.localizar(ENDERECO)).toEqual({
      situacao: 'nao_encontrado',
    });
    expect(geo.consultas).toHaveLength(5);
  });

  it('serviço fora do ar: nao_encontrado, sem insistir nas outras tentativas', async () => {
    geo.respostasLocalizar = [{ situacao: 'indisponivel' }];

    expect(await localizar.localizar(ENDERECO)).toEqual({
      situacao: 'nao_encontrado',
    });
    expect(geo.consultas).toHaveLength(1);
  });
});
