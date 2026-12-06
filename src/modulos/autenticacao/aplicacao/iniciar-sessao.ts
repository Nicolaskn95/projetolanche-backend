import type { Sessao } from '../../../contratos';
import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import {
  conteudoTokenAcesso,
  montarSessao,
  novaSessao,
  type Titular,
} from '../dominio/sessao';
import type { EmissorTokenAcesso } from './portas/emissor-token-acesso.porta';
import type { RepositorioSessoes } from './portas/repositorio-sessoes.porta';
import type { TokensOpacos } from './portas/tokens-opacos.porta';

export interface SessaoIniciada {
  /** Corpo da resposta (sessaoSchema). */
  readonly sessao: Sessao;
  /** Vai só para o cookie de renovação. */
  readonly tokenRenovacao: string;
}

/** Passo comum ao cadastro e ao login: grava a sessão e emite os dois tokens (ARQUITETURA.md, 5.2). */
export class IniciarSessao {
  constructor(
    private readonly emissorTokenAcesso: EmissorTokenAcesso,
    private readonly tokensRenovacao: TokensOpacos,
    private readonly sessoes: RepositorioSessoes,
    private readonly relogio: Relogio,
    private readonly validadeSessaoDias: number,
  ) {}

  async executar(titular: Titular): Promise<SessaoIniciada> {
    const renovacao = this.tokensRenovacao.gerar();
    const sid = await this.sessoes.criar(
      novaSessao(
        titular,
        renovacao.hash,
        this.relogio.agora(),
        this.validadeSessaoDias,
      ),
    );
    return {
      sessao: emitirSessao(this.emissorTokenAcesso, titular, sid),
      tokenRenovacao: renovacao.token,
    };
  }
}

/** Token de acesso novo (com o `sid` da sessão) e os dados atuais do titular: o corpo da sessão (sessaoSchema). */
export function emitirSessao(
  emissorTokenAcesso: EmissorTokenAcesso,
  titular: Titular,
  sid: string,
): Sessao {
  return montarSessao(
    titular,
    emissorTokenAcesso.emitir(conteudoTokenAcesso(titular, sid)),
  );
}
