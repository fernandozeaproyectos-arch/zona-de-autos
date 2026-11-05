// Provider-independent ports. No network calls or successful fake adapters.
export class NotConfiguredError extends Error {
  constructor(service: "database" | "storage" | "queue") {
    super(`${service} is not configured`);
    this.name = "NotConfiguredError";
  }
}

export interface DatabasePort {
  transaction<T>(work: (transaction: DatabaseTransaction) => Promise<T>): Promise<T>;
}
export interface DatabaseTransaction {
  // Adapters must use parameters, never interpolate user input into SQL.
  query<Row>(sql: string, parameters: readonly unknown[]): Promise<readonly Row[]>;
}
export interface StoragePort {
  // Private objects; adapter validates size/type and generates scoped, expiring URLs.
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  signedReadUrl(key: string, expiresInSeconds: number): Promise<string>;
  remove(key: string): Promise<void>;
}
export interface QueuePort {
  enqueue(kind: string, payload: unknown, idempotencyKey: string): Promise<string>;
  // Claim must atomically lease a job; handlers must tolerate at-least-once delivery.
  claim(workerId: string, leaseSeconds: number): Promise<ClaimedJob | null>;
  complete(jobId: string, leaseToken: string): Promise<void>;
  fail(jobId: string, leaseToken: string, errorCode: string): Promise<void>;
}
export interface ClaimedJob {
  id: string;
  kind: string;
  payload: unknown;
  leaseToken: string;
  attempt: number;
}
