import type { HydratedDocument } from 'mongoose';

import { traduzirChaveDuplicada } from '../../../../compartilhado/banco/chave-duplicada';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { RepositorioUsuarios } from '../../aplicacao/portas/repositorio-usuarios.porta';
import { emailJaCadastrado } from '../../dominio/erros-autenticacao';
import {
  reconstituirUsuario,
  type EmailNormalizado,
  type Usuario,
  type UsuarioLojista,
  type UsuarioLojistaNovo,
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
  async inserirLojista(usuario: UsuarioLojistaNovo): Promise<UsuarioLojista> {
    try {
      const [criado] = await this.modelo.create([usuario]);
      return { ...usuario, id: criado.id };
    } catch (erro) {
      throw traduzirChaveDuplicada(erro, { email: emailJaCadastrado });
    }
  }

  async buscarPorEmail(email: EmailNormalizado): Promise<Usuario | null> {
    return converterSeExiste(await this.modelo.findOne({ email }), paraUsuario);
  }

  async buscarPorId(id: string): Promise<Usuario | null> {
    return converterSeExiste(await this.modelo.findById(id), paraUsuario);
  }
}
