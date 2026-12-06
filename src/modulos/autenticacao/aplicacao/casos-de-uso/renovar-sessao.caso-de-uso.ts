import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { Lojas } from '../../../lojas/aplicacao/portas/lojas.porta';
import { sessaoInvalida } from '../../dominio/erros-autenticacao';
import { prazoSessao, sessaoVigente, type Titular } from '../../dominio/sessao';
import { emitirSessao, type SessaoIniciada } from '../iniciar-sessao';
import type { EmissorTokenAcesso } from '../portas/emissor-token-acesso.porta';
import type { RepositorioSessoes } from '../portas/repositorio-sessoes.porta';
import type { RepositorioUsuarios } from '../portas/repositorio-usuarios.porta';
import type { TokensOpacos } from '../portas/tokens-opacos.porta';
import { titularDe } from '../titular';

/**
 * Troca o token de renovação do cookie por um token de acesso novo (ARQUITETURA.md, 5.2).
 * Empurra o fim da sessão e devolve o mesmo token de renovação, para duas abas abertas não se
 * derrubarem. Confere de novo se o usuário e a loja existem.
 */
export class RenovarSessao {
  constructor(
    private readonly sessoes: RepositorioSessoes,
    private readonly usuarios: RepositorioUsuarios,
    private readonly lojas: Lojas,
    private readonly tokensRenovacao: TokensOpacos,
    private readonly emissorTokenAcesso: EmissorTokenAcesso,
    private readonly relogio: Relogio,
    private readonly validadeSessaoDias: number,
  ) {}

  async executar(tokenRenovacao: string | null): Promise<SessaoIniciada> {
    if (tokenRenovacao === null) throw sessaoInvalida();
    const tokenHash = this.tokensRenovacao.hashDe(tokenRenovacao);
    const { titular, sid } = await this.titularDaSessao(tokenHash);
    await this.sessoes.prorrogarPorTokenHash(
      tokenHash,
      prazoSessao(this.relogio.agora(), this.validadeSessaoDias),
    );
    return {
      sessao: emitirSessao(this.emissorTokenAcesso, titular, sid),
      tokenRenovacao,
    };
  }

  private async titularDaSessao(
    tokenHash: string,
  ): Promise<{ titular: Titular; sid: string }> {
    const sessao = await this.sessoes.buscarPorTokenHash(tokenHash);
    if (sessao === null || !sessaoVigente(sessao, this.relogio.agora()))
      throw sessaoInvalida();
    const usuario = await this.usuarios.buscarPorId(sessao.usuarioId);
    const titular =
      usuario === null ? null : await titularDe(usuario, this.lojas);
    if (titular === null) throw sessaoInvalida();
    return { titular, sid: sessao.id };
  }
}
