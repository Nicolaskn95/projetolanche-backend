import { achouDocumento } from '../../../../compartilhado/banco/achou-documento';
import type { HydratedDocument } from 'mongoose';

import { traduzirChaveDuplicada } from '../../../../compartilhado/banco/chave-duplicada';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../compartilhado/tenant/tenant-id';
import type { LojistaDaLoja } from '../../aplicacao/portas/lojistas-da-loja.porta';
import type { RepositorioUsuarios } from '../../aplicacao/portas/repositorio-usuarios.porta';
import { emailJaCadastrado } from '../../dominio/erros-autenticacao';
import {
  reconstituirUsuario,
  type EmailNormalizado,
  type Usuario,
  type UsuarioLojista,
  type UsuarioLojistaNovo,
  type UsuarioSuperAdmin,
  type UsuarioSuperAdminNovo,
} from '../../dominio/usuario';
import type { DocumentoUsuario } from './usuarios.esquema';

function paraUsuario(documento: HydratedDocument<DocumentoUsuario>): Usuario {
  const { _id, ...registro } = documento.toObject({ flattenObjectIds: true });
  return reconstituirUsuario({ ...registro, id: _id });
}

export class RepositorioUsuariosMongodb
  extends RepositorioMongoose<DocumentoUsuario>
  implements RepositorioUsuarios
{
  inserirLojista(usuario: UsuarioLojistaNovo): Promise<UsuarioLojista> {
    return this.inserir(usuario);
  }

  inserirSuperAdmin(
    usuario: UsuarioSuperAdminNovo,
  ): Promise<UsuarioSuperAdmin> {
    return this.inserir(usuario);
  }

  private async inserir<N extends object>(
    usuario: N,
  ): Promise<N & { readonly id: string }> {
    try {
      const [criado] = await this.modelo.create([usuario]);
      return { ...usuario, id: criado.id };
    } catch (erro) {
      throw traduzirChaveDuplicada(erro, { email: emailJaCadastrado });
    }
  }

  async existeSuperAdmin(): Promise<boolean> {
    return achouDocumento(await this.modelo.exists({ papel: 'super_admin' }));
  }

  async buscarPorEmail(email: EmailNormalizado): Promise<Usuario | null> {
    return converterSeExiste(await this.modelo.findOne({ email }), paraUsuario);
  }

  async buscarPorId(id: string): Promise<Usuario | null> {
    return converterSeExiste(await this.modelo.findById(id), paraUsuario);
  }

  /** `tenantId` null casa com o Super Admin, que não tem o campo. */
  async atualizarSenha(
    id: string,
    tenantId: TenantId | null,
    senhaHash: string,
  ): Promise<void> {
    await this.modelo.updateOne({ _id: id, tenantId }, { $set: { senhaHash } });
  }

  async listarPorLojas(
    tenantIds: readonly TenantId[],
  ): Promise<LojistaDaLoja[]> {
    const lojistas = await this.modelo
      .find({ tenantId: { $in: tenantIds }, papel: 'lojista' })
      .select({ tenantId: 1, nome: 1, email: 1 })
      .lean();
    return lojistas.map(({ tenantId, nome, email }) => ({
      tenantId: tenantIdDe(String(tenantId)),
      nome,
      email,
    }));
  }
}
