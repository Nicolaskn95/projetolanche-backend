import {
  rotaCalcularEntregaRaio,
  rotaEntrar,
  rotaLocalizarEnderecoEntrega,
  rotaObterEnderecoPorLocalizacao,
  rotaSair,
} from '../../../../src/contratos';
import {
  chaveContador,
  CONTAGEM_INDISPONIVEL,
  conferirContagem,
  maximoDaRota,
  rotaTemLimite,
} from '../../../../src/compartilhado/limite-requisicoes/limite-requisicoes';

describe('chaves e rotas do limite de requisições', () => {
  it('a chave do contador junta rota e IP, com o prefixo do limite', () => {
    expect(chaveContador(rotaEntrar, '10.0.0.1')).toBe(
      'limite-requisicoes:POST /api/autenticacao/entrar:10.0.0.1',
    );
  });

  it('cada IP tem o seu contador na mesma rota', () => {
    expect(chaveContador(rotaEntrar, '10.0.0.1')).not.toBe(
      chaveContador(rotaEntrar, '10.0.0.2'),
    );
  });

  it('só limita a rota cujo contrato prevê LIMITE_REQUISICOES', () => {
    expect(rotaTemLimite(rotaEntrar)).toBe(true);
    expect(rotaTemLimite(rotaSair)).toBe(false);
  });
});

describe('conferirContagem (passa ou não passa)', () => {
  it('deixa passar até o máximo da janela e recusa a seguinte com LIMITE_REQUISICOES', () => {
    expect(() => conferirContagem(10)).not.toThrow();
    expect(() => conferirContagem(11)).toThrow(
      'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.',
    );
  });

  it('deixa passar quando a contagem está indisponível (falha aberta, seção 5.2)', () => {
    expect(() => conferirContagem(CONTAGEM_INDISPONIVEL)).not.toThrow();
  });
});

describe('maximoDaRota (S6-8)', () => {
  it('as três rotas de mapa do cliente aceitam 30 por minuto', () => {
    expect(maximoDaRota(rotaLocalizarEnderecoEntrega)).toBe(30);
    expect(maximoDaRota(rotaObterEnderecoPorLocalizacao)).toBe(30);
    expect(maximoDaRota(rotaCalcularEntregaRaio)).toBe(30);
  });

  it('as demais rotas usam o padrão de 10', () => {
    expect(maximoDaRota(rotaEntrar)).toBe(10);
  });

  it('conferirContagem usa o máximo informado', () => {
    expect(() => conferirContagem(30, 30)).not.toThrow();
    expect(() => conferirContagem(31, 30)).toThrow('Muitas tentativas');
    expect(() => conferirContagem(11)).toThrow('Muitas tentativas');
  });
});
