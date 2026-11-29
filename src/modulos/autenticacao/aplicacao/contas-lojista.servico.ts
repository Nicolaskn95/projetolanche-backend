import type { FilaEmail } from '../../../compartilhado/email/fila-email.porta';
import { JOBS_ENVIO_EMAIL } from '../../../compartilhado/filas/filas';
import { tenantIdDe } from '../../../compartilhado/tenant/tenant-id';
import type { Lojas } from '../../lojas/aplicacao/portas/lojas.porta';
import { tenantIdDoUsuario } from '../dominio/usuario';
import type { EmissorLinkSenha } from './emissor-link-senha';
import type { GravarContaLojista } from './gravar-conta-lojista';
import { mensagemContaCriada } from './mensagem-conta-criada';
import type {
  ContaLojistaCriada,
  ContasLojistaParaAdministracao,
  DadosContaLojista,
} from './portas/contas-lojista-para-administracao.porta';
import type { HashSenha } from './portas/hash-senha.porta';
import type { RepositorioUsuarios } from './portas/repositorio-usuarios.porta';
import type { TokensOpacos } from './portas/tokens-opacos.porta';

/**
 * RF14, E6-9 (a): a conta de lojista criada pelo Super Admin. O lojista nasce com o hash de uma
 * senha aleatória que ninguém conhece (RNF08) e define a dele pelo link enviado por e-mail.
 */
export class ContasLojista implements ContasLojistaParaAdministracao {
  constructor(
    private readonly gravarConta: GravarContaLojista,
    private readonly hashSenha: HashSenha,
    private readonly tokensOpacos: TokensOpacos,
    private readonly usuarios: RepositorioUsuarios,
    private readonly lojas: Lojas,
    private readonly emissorLink: EmissorLinkSenha,
    private readonly filaEmail: FilaEmail,
  ) {}

  async criarSemSenha(dados: DadosContaLojista): Promise<ContaLojistaCriada> {
    const senhaHash = await this.hashSenha.gerar(
      this.tokensOpacos.gerar().token,
    );
    const { usuario, loja } = await this.gravarConta.executar(dados, senhaHash);
    return { tenantId: tenantIdDe(loja.id), usuarioId: usuario.id };
  }

  async enviarLinkDefinirSenha(usuarioId: string): Promise<void> {
    const usuario = (await this.usuarios.buscarPorId(usuarioId))!;
    const tenantId = tenantIdDoUsuario(usuario)!;
    const loja = (await this.lojas.obterResumo(tenantId))!;
    const link = await this.emissorLink.emitir(usuario);
    await this.filaEmail.enfileirar(JOBS_ENVIO_EMAIL.contaCriada, {
      tenantId,
      mensagem: mensagemContaCriada(usuario, loja.nome, link),
    });
  }
}
