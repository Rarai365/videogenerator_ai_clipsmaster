import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { StorageObjectRef, StorageProvider } from "./types.js";

export interface S3StorageConfig {
  region: string;
  endpoint?: string; // set for MinIO / non-AWS S3-compatible storage
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean; // required by MinIO
}

/** S3-compatible object storage (works against AWS S3 in prod, MinIO in dev/test). */
export class S3StorageProvider implements StorageProvider {
  readonly name = "s3";
  private client: S3Client;

  constructor(config: S3StorageConfig) {
    this.client = new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      forcePathStyle: config.forcePathStyle ?? Boolean(config.endpoint),
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async getUploadUrl(
    ref: StorageObjectRef,
    opts?: { expiresInSeconds?: number; contentType?: string },
  ): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: ref.bucket,
      Key: ref.key,
      ContentType: opts?.contentType,
    });
    return getSignedUrl(this.client, command, { expiresIn: opts?.expiresInSeconds ?? 3600 });
  }

  async getDownloadUrl(ref: StorageObjectRef, opts?: { expiresInSeconds?: number }): Promise<string> {
    const command = new GetObjectCommand({ Bucket: ref.bucket, Key: ref.key });
    return getSignedUrl(this.client, command, { expiresIn: opts?.expiresInSeconds ?? 900 });
  }

  async putObject(ref: StorageObjectRef, body: Buffer | Uint8Array, contentType?: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({ Bucket: ref.bucket, Key: ref.key, Body: body, ContentType: contentType }),
    );
  }

  async getObjectBuffer(ref: StorageObjectRef): Promise<Buffer> {
    const res = await this.client.send(new GetObjectCommand({ Bucket: ref.bucket, Key: ref.key }));
    const stream = res.Body as AsyncIterable<Uint8Array>;
    const chunks: Uint8Array[] = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks);
  }

  async deleteObject(ref: StorageObjectRef): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: ref.bucket, Key: ref.key }));
  }

  async deletePrefix(bucket: string, prefix: string): Promise<void> {
    let continuationToken: string | undefined;
    do {
      const listRes = await this.client.send(
        new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: continuationToken }),
      );
      const objects = listRes.Contents ?? [];
      await Promise.all(
        objects
          .filter((o) => o.Key)
          .map((o) => this.client.send(new DeleteObjectCommand({ Bucket: bucket, Key: o.Key! }))),
      );
      continuationToken = listRes.NextContinuationToken;
    } while (continuationToken);
  }
}

export function createStorageProviderFromEnv(env: NodeJS.ProcessEnv = process.env): S3StorageProvider {
  return new S3StorageProvider({
    region: env.S3_REGION ?? "us-east-1",
    endpoint: env.S3_ENDPOINT,
    accessKeyId: env.S3_ACCESS_KEY_ID ?? "minioadmin",
    secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? "minioadmin",
    forcePathStyle: env.S3_FORCE_PATH_STYLE === "true" || Boolean(env.S3_ENDPOINT),
  });
}
