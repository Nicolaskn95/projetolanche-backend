import type { Cifrador } from '../../../compartilhado/criptografia/cifrador.porta';
import type { ConexaoPix } from '../../lojas/dominio/conexao-pix';
import type { CredenciaisProvedor } from './portas/provedor-pix.porta';

/** Os tokens da conexão em texto puro, só na memória (RNF08). */
export function decifrarCredenciais(
  cifrador: Cifrador,
  conexao: ConexaoPix,
): CredenciaisProvedor {
  return {
    idConta: conexao.idConta,
    tokenAcesso: cifrador.decifrar(conexao.tokenAcessoCifrado),
    tokenRenovacao: cifrador.decifrar(conexao.tokenRenovacaoCifrado),
    expiraEm: conexao.expiraEm,
  };
}

/** Os dois tokens cifrados, prontos para gravar (RNF08). */
export function cifrarTokens(
  cifrador: Cifrador,
  tokens: Pick<
    CredenciaisProvedor,
    'tokenAcesso' | 'tokenRenovacao' | 'expiraEm'
  >,
): Pick<
  ConexaoPix,
  'tokenAcessoCifrado' | 'tokenRenovacaoCifrado' | 'expiraEm'
> {
  return {
    tokenAcessoCifrado: cifrador.cifrar(tokens.tokenAcesso),
    tokenRenovacaoCifrado: cifrador.cifrar(tokens.tokenRenovacao),
    expiraEm: tokens.expiraEm,
  };
}
