import type {
  ConteudoTokenAcesso,
  TrocarSenhaEntrada,
} from '../../../../contratos';
import type { UnidadeTrabalho } from '../../../../compartilhado/banco/unidade-trabalho.porta';
import { naoAutenticado } from '../../../../compartilhado/autenticacao/erros-acesso';
import { registrarErro } from '../../../../compartilhado/observabilidade/registrar-erro';
import type { MensagemEstruturada } from '../../../../compartilhado/observabilidade/campos-registro';
import { senhaAtualIncorreta } from '../../dominio/erros-autenticacao';
import { tenantIdDoUsuario } from '../../dominio/usuario';
import type { EncerradorConexoesSessao } from '../portas/encerrador-conexoes-sessao.porta';
import type { HashSenha } from '../portas/hash-senha.porta';
import type { RepositorioSessoes } from '../portas/repositorio-sessoes.porta';
import type { RepositorioUsuarios } from '../portas/repositorio-usuarios.porta';

interface Registro {
  error(mensagem: string | MensagemEstruturada): void;
}

/**
 * RF39 e RF14: o próprio usuário troca a senha pelo perfil. Com a senha atual certa, grava a nova e
 * encerra todas as outras sessões dele (a do aparelho que trocou continua), numa transação; depois
 * derruba as conexões do tempo real das sessões encerradas. Falha nessa última etapa vai para o
 * log e não desfaz a troca: a guarda do token já barra essas sessões. O usuário é o `sub` do
 * token, nunca um dado do corpo da requisição.
 */
export class TrocarSenha {
  constructor(
    private readonly unidade: UnidadeTrabalho,
    private readonly usuarios: RepositorioUsuarios,
    private readonly sessoes: RepositorioSessoes,
    private readonly hashSenha: HashSenha,
    private readonly encerradorConexoes: EncerradorConexoesSessao,
    private readonly registro: Registro,
  ) {}

  async executar(
    entrada: TrocarSenhaEntrada,
    { sub, sid }: ConteudoTokenAcesso,
  ): Promise<void> {
    const usuario = await this.usuarios.buscarPorId(sub);
    if (usuario === null || sid === undefined) throw naoAutenticado();
    if (!(await this.hashSenha.conferir(entrada.senhaAtual, usuario.senhaHash)))
      throw senhaAtualIncorreta();
    const novoHash = await this.hashSenha.gerar(entrada.novaSenha);
    const encerradas = await this.unidade.executar(async () => {
      await this.usuarios.atualizarSenha(
        usuario.id,
        tenantIdDoUsuario(usuario),
        novoHash,
      );
      return this.sessoes.revogarOutrasDoUsuario(usuario.id, sid);
    });
    this.derrubarConexoes(encerradas);
  }

  private derrubarConexoes(sids: readonly string[]): void {
    try {
      this.encerradorConexoes.encerrar(sids);
    } catch (erro) {
      registrarErro(
        this.registro,
        'Falha ao derrubar as conexões do tempo real das sessões encerradas pela troca de senha.',
        erro,
      );
    }
  }
}
