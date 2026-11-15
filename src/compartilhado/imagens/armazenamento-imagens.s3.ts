import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { OnModuleDestroy } from '@nestjs/common';

import type { ConfiguracaoArmazenamento } from '../configuracao/configuracao';
import type { ArmazenamentoImagens } from './armazenamento-imagens.porta';

/** Imagens por chave na API S3: MinIO local (estilo caminho) e Cloudflare R2 em produção. */
export class ArmazenamentoImagensS3
  implements ArmazenamentoImagens, OnModuleDestroy
{
  private readonly cliente: S3Client;
  private readonly bucket: string;

  constructor(configuracao: ConfiguracaoArmazenamento) {
    this.bucket = configuracao.bucket;
    this.cliente = new S3Client({
      endpoint: configuracao.endpoint,
      region: configuracao.regiao,
      forcePathStyle: configuracao.estiloCaminho,
      credentials: {
        accessKeyId: configuracao.chaveAcesso,
        secretAccessKey: configuracao.chaveSecreta,
      },
    });
  }

  async gravar(chave: string, conteudo: Buffer): Promise<void> {
    await this.cliente.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: chave,
        Body: conteudo,
        ContentType: 'image/webp',
        // Cada envio tem chave nova, então o arquivo de uma chave nunca muda.
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
  }

  async remover(chave: string): Promise<void> {
    await this.cliente.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: chave }),
    );
  }

  onModuleDestroy(): void {
    this.cliente.destroy();
  }
}
