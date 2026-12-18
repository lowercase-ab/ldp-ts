// Namespace-admin container provisioning (`client.admin()`), the same as the
// Bun client's: `provision(manifest)` creates or updates, `delete*` removes.

import type {
  AppliedCatalog,
  AppliedDatabase,
  AppliedKv,
  AppliedQueue,
  CatalogInfo,
  DatabaseInfo,
  EnsureCatalogOptions,
  EnsureDatabaseOptions,
  EnsureKvOptions,
  EnsureQueueOptions,
  KvInfo,
  QueueInfo,
  ResourceApplied,
} from './index.ts';

/**
 * Declarative namespace infrastructure manifest passed to
 * `admin.admin().provision(opts)` (requires a namespace `admin` token).
 *
 * Define this once in your application so your explicit bootstrap script
 * (`admin.admin().provision(CONTAINERS)`) and your `read_write` runtime startup
 * (`client.setup({ containers: CONTAINERS, ... })`) share one source of truth.
 */
export interface ProvisionOptions {
  /** SQL databases to create/update (array of names for defaults, or map of name -> options). */
  databases?: readonly string[] | Record<string, EnsureDatabaseOptions>;
  /** Search catalogs to create/update (array of names for defaults, or map of name -> options). */
  catalogs?: readonly string[] | Record<string, EnsureCatalogOptions>;
  /** Key-value stores to create/update (array of names for defaults, or map of name -> options). */
  kvs?: readonly string[] | Record<string, EnsureKvOptions>;
  /** Queues to create/update (map of name -> options; `subjects` is required per queue). */
  queues?: Record<string, EnsureQueueOptions>;
}

export interface ProvisionReport {
  databases: Array<{ name: string; applied: ResourceApplied; database: DatabaseInfo }>;
  catalogs: Array<{ name: string; applied: ResourceApplied; catalog: CatalogInfo }>;
  kvs: Array<{ name: string; applied: ResourceApplied; kv: KvInfo }>;
  queues: Array<{ name: string; applied: ResourceApplied; queue: QueueInfo }>;
}

/** Extract all declared container names from a `ProvisionOptions` manifest. */
export function provisionContainerNames(opts: ProvisionOptions): {
  databases: string[];
  catalogs: string[];
  kvs: string[];
  queues: string[];
} {
  const namesOf = (v?: readonly string[] | Record<string, unknown>): string[] =>
    !v ? [] : Array.isArray(v) ? [...v] : Object.keys(v);
  return {
    databases: namesOf(opts.databases),
    catalogs: namesOf(opts.catalogs),
    kvs: namesOf(opts.kvs),
    queues: opts.queues ? Object.keys(opts.queues) : [],
  };
}

function entriesOf<T>(
  v: readonly string[] | Record<string, T> | undefined,
): Array<[string, T | undefined]> {
  if (!v) return [];
  if (Array.isArray(v)) return v.map((name) => [name, undefined]);
  return Object.entries(v);
}

/** Structural contract for binary `Client` methods wrapped by `NamespaceAdmin`. */
export interface NamespaceAdminClient {
  readonly namespace: string;
  _ensureDatabase(name: string, opts?: EnsureDatabaseOptions): Promise<AppliedDatabase>;
  _deleteDatabase(name: string): Promise<boolean>;
  _ensureCatalog(name: string, opts?: EnsureCatalogOptions): Promise<AppliedCatalog>;
  _deleteCatalog(name: string): Promise<boolean>;
  _ensureKv(name: string, opts?: EnsureKvOptions): Promise<AppliedKv>;
  _deleteKv(name: string): Promise<boolean>;
  _ensureQueue(name: string, opts: EnsureQueueOptions): Promise<AppliedQueue>;
  _deleteQueue(name: string): Promise<boolean>;
}

/**
 * Idempotently create or update every container in `opts` against `client`
 * (requires a namespace `admin` token; fails fast with `ResourceError(403)`
 * otherwise).
 */
export async function runProvision(
  client: NamespaceAdminClient,
  opts: ProvisionOptions,
): Promise<ProvisionReport> {
  const report: ProvisionReport = { databases: [], catalogs: [], kvs: [], queues: [] };

  for (const [name, spec] of entriesOf(opts.databases)) {
    const res = await client._ensureDatabase(name, spec);
    report.databases.push({ name, applied: res.applied, database: res.database });
  }
  for (const [name, spec] of entriesOf(opts.catalogs)) {
    const res = await client._ensureCatalog(name, spec);
    report.catalogs.push({ name, applied: res.applied, catalog: res.catalog });
  }
  for (const [name, spec] of entriesOf(opts.kvs)) {
    const res = await client._ensureKv(name, spec);
    report.kvs.push({ name, applied: res.applied, kv: res.kv });
  }
  for (const [name, spec] of Object.entries(opts.queues ?? {})) {
    const res = await client._ensureQueue(name, spec);
    report.queues.push({ name, applied: res.applied, queue: res.queue });
  }

  return report;
}

/**
 * Explicit namespace-admin handle obtained via `client.admin()`.
 *
 * Groups infrastructure container mutations (databases, catalogs, key-values,
 * queues) separately from everyday `read_write` application operations so
 * bootstrap/provisioning code stays visually and structurally distinct.
 */
export class NamespaceAdmin {
  private readonly client: NamespaceAdminClient;

  constructor(client: NamespaceAdminClient) {
    this.client = client;
  }

  /** Namespace this admin handle targets. */
  get namespace(): string {
    return this.client.namespace;
  }

  /** Idempotently create or update every container in `opts` (namespace `admin`). */
  provision(opts: ProvisionOptions): Promise<ProvisionReport> {
    return runProvision(this.client, opts);
  }


  /** Delete a SQL database (`false` if absent; namespace `admin`). */
  deleteDatabase(name: string): Promise<boolean> {
    return this.client._deleteDatabase(name);
  }


  /** Delete a search catalog and all its collections (`false` if absent; namespace `admin`). */
  deleteCatalog(name: string): Promise<boolean> {
    return this.client._deleteCatalog(name);
  }


  /** Delete a key-value store (`false` if absent; namespace `admin`). */
  deleteKv(name: string): Promise<boolean> {
    return this.client._deleteKv(name);
  }


  /** Delete a queue (`false` if absent; namespace `admin`). */
  deleteQueue(name: string): Promise<boolean> {
    return this.client._deleteQueue(name);
  }
}
