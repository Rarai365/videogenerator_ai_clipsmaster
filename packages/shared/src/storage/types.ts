export interface StorageObjectRef {
  bucket: string;
  key: string;
}

export interface StorageProvider {
  readonly name: string;

  /** Signed URL the browser can PUT directly to (used for resumable/multipart-style uploads). */
  getUploadUrl(ref: StorageObjectRef, opts?: { expiresInSeconds?: number; contentType?: string }): Promise<string>;

  /** Signed URL for private, time-limited read access (never expose raw bucket URLs). */
  getDownloadUrl(ref: StorageObjectRef, opts?: { expiresInSeconds?: number }): Promise<string>;

  putObject(ref: StorageObjectRef, body: Buffer | Uint8Array, contentType?: string): Promise<void>;

  getObjectBuffer(ref: StorageObjectRef): Promise<Buffer>;

  deleteObject(ref: StorageObjectRef): Promise<void>;

  /** Deletes all objects under a key prefix - used for temp-artifact cleanup jobs. */
  deletePrefix(bucket: string, prefix: string): Promise<void>;
}
