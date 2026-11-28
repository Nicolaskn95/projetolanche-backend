import { emailSchema, senhaSchema } from '../../../../contratos';
import { ErroAplicacao } from '../../../../compartilhado/erros/erro-aplicacao';
import type { CriarPrimeiroSuperAdmin } from '../../aplicacao/casos-de-uso/criar-primeiro-super-admin.caso-de-uso';

type Ambiente = Readonly<Record<string, string | undefined>>;

/** Lê e valida as duas variáveis; devolve o nome da que falhou, nunca o valor. */
function lerCredenciais(
  ambiente: Ambiente,
): { email: string; senha: string } | { invalida: string } {
  const email = emailSchema.safeParse(ambiente.SUPER_ADMIN_EMAIL);
  if (!email.success) return { invalida: 'SUPER_ADMIN_EMAIL' };
  const senha = senhaSchema.safeParse(ambiente.SUPER_ADMIN_SENHA);
  if (!senha.success) return { invalida: 'SUPER_ADMIN_SENHA' };
  return { email: email.data, senha: senha.data };
}

/**
 * Comando `npm run criar-super-admin` (RF14, RNF08): devolve o código de saída do processo.
 * A senha nunca é escrita na saída.
 */
export async function executarComandoCriarSuperAdmin(
  ambiente: Ambiente,
  caso: CriarPrimeiroSuperAdmin,
  escrever: (texto: string) => void,
): Promise<number> {
  const credenciais = lerCredenciais(ambiente);
  if ('invalida' in credenciais) {
    escrever(`Variável ausente ou inválida: ${credenciais.invalida}`);
    return 1;
  }
  try {
    const resultado = await caso.executar(credenciais);
    escrever(
      resultado === 'criado' ? 'Super Admin criado' : 'Super Admin já existe',
    );
    return 0;
  } catch (erro) {
    if (!(erro instanceof ErroAplicacao)) throw erro;
    escrever(`SUPER_ADMIN_EMAIL: ${erro.message} Nada foi gravado.`);
    return 1;
  }
}
