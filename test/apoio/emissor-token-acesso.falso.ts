import type { ConteudoTokenAcesso } from '../../src/contratos';
import type { EmissorTokenAcesso } from '../../src/modulos/autenticacao/aplicacao/portas/emissor-token-acesso.porta';
import type { TokenAcessoEmitido } from '../../src/modulos/autenticacao/dominio/sessao';

/** O "token" é o próprio conteúdo em JSON, para o teste ler o que foi emitido. */
export class EmissorTokenAcessoFalso implements EmissorTokenAcesso {
  emitir(conteudo: ConteudoTokenAcesso): TokenAcessoEmitido {
    return { token: JSON.stringify(conteudo), validadeSegundos: 900 };
  }
}
