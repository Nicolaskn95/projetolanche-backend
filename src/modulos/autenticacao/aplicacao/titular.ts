import type { Lojas } from '../../lojas/aplicacao/portas/lojas.porta';
import type { Titular } from '../dominio/sessao';
import type { Usuario } from '../dominio/usuario';

/**
 * Junta o usuário à sua loja. Lojista cuja loja não existe mais não tem titular (null):
 * login e renovação recusam a sessão, cada um com o seu erro.
 */
export async function titularDe(
  usuario: Usuario,
  lojas: Lojas,
): Promise<Titular | null> {
  if (usuario.papel === 'super_admin') return { usuario, loja: null };
  const loja = await lojas.obterResumo(usuario.tenantId);
  return loja === null ? null : { usuario, loja };
}
