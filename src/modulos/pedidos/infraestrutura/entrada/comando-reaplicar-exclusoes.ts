import { z } from 'zod';

import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { idSchema } from '../../../../contratos';
import { MENSAGEM_DADOS_EXCLUIDOS } from '../../aplicacao/casos-de-uso/excluir-dados-cliente.caso-de-uso';
import type {
  ExclusaoRegistrada,
  ReaplicarExclusoes,
} from '../../aplicacao/casos-de-uso/reaplicar-exclusoes.caso-de-uso';

/**
 * Uma linha do arquivo: a do log da exclusão (G4, com a mensagem dela) ou a gerada a partir dos
 * clientes já anonimizados do banco de origem (sem mensagem). Outra mensagem não é exclusão.
 */
const linhaExclusaoSchema = z.object({
  mensagem: z.literal(MENSAGEM_DADOS_EXCLUIDOS).optional(),
  tenantId: idSchema,
  clienteId: idSchema,
});

function exclusaoDaLinha(linha: string): ExclusaoRegistrada | null {
  try {
    const lida = linhaExclusaoSchema.safeParse(JSON.parse(linha));
    if (!lida.success) return null;
    return {
      tenantId: lida.data.tenantId as TenantId,
      clienteId: lida.data.clienteId,
    };
  } catch {
    return null;
  }
}

/**
 * Comando `npm run reaplicar-exclusoes -- <arquivo>` (RNF09, gap G5): depois de restaurar um
 * backup, reaplica a exclusão dos clientes listados no arquivo, uma exclusão JSON por linha.
 * Devolve o código de saída. Escreve só quantidades (RNF13).
 */
export async function executarComandoReaplicarExclusoes(
  argumentos: readonly string[],
  lerArquivo: (caminho: string) => Promise<string>,
  caso: Pick<ReaplicarExclusoes, 'executar'>,
  escrever: (texto: string) => void,
): Promise<number> {
  const [caminho] = argumentos;
  if (caminho === undefined) {
    escrever(
      'Uso: npm run reaplicar-exclusoes -- <arquivo com uma exclusão por linha>',
    );
    return 2;
  }
  try {
    const linhas = (await lerArquivo(caminho))
      .split('\n')
      .filter((linha) => linha.trim() !== '');
    const exclusoes = linhas
      .map(exclusaoDaLinha)
      .filter((exclusao) => exclusao !== null);
    const anonimizados = await caso.executar(exclusoes);
    escrever(
      `${exclusoes.length} exclusão(ões) lida(s), ${linhas.length - exclusoes.length} linha(s) ignorada(s); ${anonimizados} cliente(s) anonimizado(s) agora`,
    );
    return 0;
  } catch {
    escrever('Falha ao reaplicar as exclusões. Verifique o arquivo e o banco.');
    return 1;
  }
}
