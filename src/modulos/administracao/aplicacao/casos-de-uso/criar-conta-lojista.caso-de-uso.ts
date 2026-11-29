import type {
  CriarContaLojistaEntrada,
  LojaAdmin,
} from '../../../../contratos';
import type { AssinaturasParaAdministracao } from '../../../assinaturas/aplicacao/portas/assinaturas-para-administracao.porta';
import type { ContasLojistaParaAdministracao } from '../../../autenticacao/aplicacao/portas/contas-lojista-para-administracao.porta';
import type { LojistasDaLojaConsulta } from '../../../autenticacao/aplicacao/portas/lojistas-da-loja.porta';
import type { LojasParaAdministracao } from '../../../lojas/aplicacao/portas/lojas-para-administracao.porta';
import { montarLojaAdmin } from '../montar-loja-admin';
import { registrarErro } from '../../../../compartilhado/observabilidade/registrar-erro';
import { type MensagemEstruturada } from '../../../../compartilhado/observabilidade/campos-registro';

interface Registro {
  error(mensagem: string | MensagemEstruturada): void;
}

/**
 * RF14, E6-9 (a): cria a conta do lojista (loja, usuário e assinatura em teste, numa transação) e
 * manda o e-mail com o link de definir a senha. Falha ao enfileirar o e-mail mantém a conta: o erro
 * vai para o log com o `sub` e o `tenantId` (nunca e-mail nem token) e o lojista pede outro link em
 * "Esqueci a senha".
 */
export class CriarContaLojista {
  constructor(
    private readonly contas: ContasLojistaParaAdministracao,
    private readonly lojas: LojasParaAdministracao,
    private readonly lojistas: LojistasDaLojaConsulta,
    private readonly assinaturas: AssinaturasParaAdministracao,
    private readonly registro: Registro,
  ) {}

  async executar(
    entrada: CriarContaLojistaEntrada,
    superAdminId: string,
  ): Promise<LojaAdmin> {
    const { tenantId, usuarioId } = await this.contas.criarSemSenha(entrada);
    await this.contas
      .enviarLinkDefinirSenha(usuarioId)
      .catch((erro: unknown) => {
        registrarErro(
          this.registro,
          'Falha ao enviar o link de definir a senha da conta criada.',
          erro,
          { superAdminId, tenantId },
        );
      });
    const loja = (await this.lojas.obter(tenantId))!;
    const [lojistas, [assinatura]] = await Promise.all([
      this.lojistas.listarPorLojas([tenantId]),
      this.assinaturas.listarPorLojas([loja]),
    ]);
    return montarLojaAdmin(loja, lojistas[0], assinatura);
  }
}
