import { rotaEntrar, rotaSair } from '../../../../src/contratos';
import {
  chaveContador,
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
