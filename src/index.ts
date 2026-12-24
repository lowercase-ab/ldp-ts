// Client for ldp, for Bun and Node.
//
// A client keeps a primary TCP connection bound to one namespace (for pub/sub,
// topology and pushed ROUTES) plus lazy pinned peer connections to the leaders
// and read replicas named in ROUTES so KV, SQL, Lock and Search operations go
// directly in 0 hops (falling back to 1-hop server forwarding if a peer is not
// directly reachable yet).

import { type Bound, resolveSql } from './bind.ts';
export { bind, Bound, type OptionalBound, subject, subjectToken } from './bind.ts';
import { NamespaceAdmin } from './provision.ts';
export { NamespaceAdmin, provisionContainerNames, runProvision, type ProvisionOptions, type ProvisionReport } from './provision.ts';
import {
  ClosedError,
  IncompatibleVersionError,
  KvError,
  LdpError,
  LockError,
  NoRespondersError,
  QueueError,
  RateLimitedError,
  RefusedError,
  ResourceError,
  SqlError,
  TimeoutError,
  TimerError,
  UnknownError,
  UnreachableError,
} from './errors.ts';
import { wholeSecs } from './errors.ts';
export {
  ClosedError,
  IncompatibleVersionError,
  KvError,
  kvErrorKind,
  LdpError,
  LockError,
  NoRespondersError,
  QueueError,
  RateLimitedError,
  RefusedError,
  ResourceError,
  SqlError,
  statusErrorKind,
  TimeoutError,
  TimerError,
  UnknownError,
  UnreachableError,
  type ErrorKind,
  wholeSecs,
} from './errors.ts';
import type { Socket } from 'node:net';
import { connect as tlsConnect } from 'node:tls';

const nowMs = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function pathSegment(s: string): string {
  if (s === '.' || s === '..' || s.includes('\0')) {
    throw new LdpError(`'${s}' cannot be used as a name or id in a path segment`, 'invalid');
  }
  return encodeURIComponent(s);
}

class InFlightDisconnectError extends ClosedError {}

import {
  type Auth,
  type DeadLetterMeta,
  type Delivered,
  ERR_AUTH,
  ERR_PERMISSION,
  ERR_RATE_LIMITED,
  ERR_SUBJECT,
  ERR_VERSION,
  FEATURES,
  type Frame,
  FrameSplitter,
  type Headers,
  KV_MOVED,
  KV_UNAVAILABLE,
  type KvBatchItem,
  type KvEntry,
  type KvOp,
  type KvReply,
  LOCK_MOVED,
  LOCK_NOT_FOUND,
  LOCK_UNAVAILABLE,
  type LockHolderInfo,
  type LockInfo,
  type LockOp,
  type LockReply,
  type TimerOp,
  type TimerReply,
  type TimestampInput,
  MIN_VERSION,
  parseDeadLetterHeaders,
  type NodeAddr,
  type PeekedMessage,
  PING,
  PONG,
  type QueueOp,
  type QueueReply,
  type RequeueError,
  ROUTE_DB,
  KV_INVALID,
  ROUTE_KV,
  ROUTE_LOCKS,
  ROUTE_QUEUE,
  ROUTE_SEARCH,
  SEARCH_CHUNK_FINAL,
  type Role,
  type Route,
  SqlAnswerBuilder,
  SqlChunkDecoder,
  type SqlColumn,
  type SqlParam,
  type SqlResult,
  type SqlRowBatch,
  type SqlStream,
  STATUS_HEADER,
  STATUS_NO_RESPONDERS,
  VERSION,
  decode,
  decodeSqlAnswer,
  encodeAdmin,
  encodeConnect,
  encodeKv,
  encodeLock,
  encodePub,
  encodeQueue,
  encodeSearch,
  encodeSql,
  DecodedDelivered,
  DecodedKvEntry,
  encodeSqlCancel,
  encodeSub,
  encodeTimer,
  encodeUnsub,
  newInbox,
  parseTimestamp,
  parseOptTimestamp,
  toRfc3339,
  toTimestampDate,
  toUnixMicros,
} from './proto.ts';
import * as sw from './searchwire.ts';

export type {
  Auth,
  DeadLetterMeta,
  Delivered,
  Headers,
  KvBatchItem,
  KvEntry,
  NodeAddr,
  PeekedMessage,
  RequeueError,
  Role,
  Route,
  TimerOp,
  TimerReply,
  TimestampInput,
  SqlColumn,
  SqlParam,
  SqlResult,
  SqlRowBatch,
  SqlScalarType,
  SqlStream,
  SqlType,
  SqlValue,
} from './proto.ts';
export {
  CONTENT_TYPE,
  ERR_VERSION,
  FEATURES,
  MIN_VERSION,
  SEARCH_CHUNK_FINAL,
  SqlAnswerBuilder,
  SqlChunkDecoder,
  MAX_DELAY_MS,
  SCHEDULE_HEADER,
  KV_HEADER,
  KEY_HEADER,
  KEY_BASE64_HEADER,
  OP_HEADER,
  STATUS_HEADER,
  STATUS_NO_RESPONDERS,
  VERSION_HEADER,
  TIME_HEADER,
  DLQ_QUEUE_HEADER,
  DLQ_CONSUMER_HEADER,
  DLQ_SUBJECT_HEADER,
  DLQ_SEQ_HEADER,
  DLQ_DELIVERIES_HEADER,
  DLQ_MSG_ID_HEADER,
  parseKvEvent,
  parseDeadLetterHeaders,
  parseOptTimestamp,
  parseTimestamp,
  T_SEARCH_CHUNK,
  TICK_HEADER,
  toRfc3339,
  toTimestampDate,
  toUnixMicros,
  VERSION,
  encodeSqlCancel,
  encodeTimer,
  newInbox,
} from './proto.ts';
export {
  type KvEvent,
  type KvEventOp,
} from './proto.ts';
export {
  SEARCH_CONFLICT,
  SEARCH_INTERNAL,
  SEARCH_INVALID,
  SEARCH_MEMORY_FULL,
  SEARCH_NOT_FOUND,
  SEARCH_PAYLOAD_TOO_LARGE,
  SEARCH_PERMISSION,
  SEARCH_UNAUTHENTICATED,
  SEARCH_UNAVAILABLE,
  SearchError,
  decodeSearchReply,
  encodeDeleteCollection,
  encodeDeleteDoc,
  encodeDeleteWhere,
  encodeEnsureCollection,
  encodeGetCollection,
  encodeGetDoc,
  encodeImportDocs,
  encodeListCollections,
  encodeMultiSearch,
  encodePatchDoc,
  encodeSearch as encodeSearchOp,
  encodeUpsertDoc,
  searchCodeToStatus,
  statusToSearchCode,
} from './searchwire.ts';
import { KEY_EXCHANGE, NO_PIN, rootFor, SERVER_NAME, splitPin } from './tls.ts';

export { fingerprint, splitPin } from './tls.ts';
export type {
  AppliedCollection,
  Catalog,
  CatalogSnapshot,
  CollationSpec,
  CollationStrength,
  Collection,
  CollectionInfo,
  CollectionSpec,
  DecodedSearchReply,
  DeleteWhereOptions,
  FacetCount,
  FacetResult,
  FacetSpec,
  FacetStats,
  FieldChange,
  FieldScalarType,
  FieldSpec,
  FieldType,
  FieldVectorDimensions,
  ImportItemResult,
  IncludeSpec,
  JoinSpec,
  LinkSpec,
  MultiSearchItem,
  SchemaDiff,
  SearchHit,
  SearchParam,
  SearchQuery,
  SearchResult,
  SearchWireError,
  VectorQuery,
  WaitReadyOptions,
} from './searchwire.ts';

export interface Options {
  /**
   * `host:port` of one or more nodes. More are discovered after connecting.
   * The connection string from the web interface splits on commas into these:
   * its last address carries `?pin=`, the cluster's certificate fingerprint.
   */
  seeds: string[];
  /** The cluster's certificate fingerprint, when it is not on the last seed as `?pin=`. */
  pin?: string;
  namespace: string;
  /** An API token (`ldp_…`), or `user` and `password`. */
  token?: string;
  user?: string;
  password?: string;
  /** Shown in the server's logs. */
  name?: string;
  /** Per node, in milliseconds. Default 3000. */
  connectTimeoutMs?: number;
  /** Messages published while disconnected are kept, up to this many. Default 10000. */
  maxPending?: number;
  /** The connection was lost (`reconnecting`), is back, or is closed for good. */
  onStatus?: (status: 'connected' | 'reconnecting' | 'closed', detail?: string) => void;
  /** The server refused an operation without closing the connection (for example a publish). */
  onError?: (message: string) => void;
}

export interface Message {
  subject: string;
  /** The subject to answer the message on, if its publisher gave one (a requester's inbox, for example). */
  reply?: string;
  /** Its headers, in order (empty if it has none). */
  headers: Headers;
  payload: Uint8Array;
  /** The payload as UTF-8 text. */
  text(): string;
  /** The first value of a header; names are compared without regard to case. */
  header(name: string): string | undefined;
  /** Publish an answer on the message's reply subject; false if it has none. */
  respond(payload?: Uint8Array | string, opts?: PublishOptions): boolean;
}

export interface PublishOptions {
  /** Headers to send with the message, such as `content-type`. A record, or pairs when a name repeats. */
  headers?: Record<string, string> | Headers;
  /** The subject receivers answer the message on. */
  reply?: string;
}

export interface StoredPublishOptions extends PublishOptions {
  /** Optional message id; a kept message with the same id is replaced. */
  msgId?: string;
  /** Force an immediate WAL `fdatasync` on the leader and every in-sync replica of durable collecting queues. */
  sync?: boolean;
}

export interface StoredPublishResult {
  queues: number;
  reached: number;
}

export interface RequestOptions {
  headers?: Record<string, string> | Headers;
  /** Milliseconds to wait for the reply. Default 5000. */
  timeoutMs?: number;
}

export interface Subscription {
  unsubscribe(): void;
}

/** Options for `client.db(name).sql(...)`. */
export interface SqlOptions {
  /** Continue the transaction this session id names (from an earlier answer). */
  session?: string;
  /** Allow read-only statements to run on any read replica (voters or async read replicas). */
  stale?: boolean;
  /** Minimum database LSN required on stale reads (read-your-writes). */
  minLsn?: number | bigint;
}

/** A SQL request's results, one per statement. */
export interface SqlAnswer {
  results: SqlResult[];
  /** Set while a transaction is open (after `begin`): pass it back in `session`. */
  session?: string;
  /** The copy's visible LSN when the query completed (pass back as `minLsn` on stale reads). */
  lsn?: number;
}


/** A key-value value entry with convenience helpers. */
export interface KvValue extends KvEntry {
  text(): string;
  json(): unknown;
}

export interface KvPutOptions {
  /** Only write if the key is currently at this version (`0n`: must not exist). */
  expect?: bigint;
  /** Time to live in seconds (`0`: forever; omitted: KV store default). */
  ttlSecs?: number;
  headers?: Record<string, string> | Headers;
  /** Force an immediate WAL `fdatasync` on the leader and every in-sync replica before confirming. */
  sync?: boolean;
}

export interface KvDeleteOptions {
  /** Only delete if the key is currently at this version. */
  expect?: bigint;
  /** Force an immediate WAL `fdatasync` on the leader and every in-sync replica before confirming. */
  sync?: boolean;
}

/** One write of `KvStore.batch`: a value for a key, or its delete. */
export interface KvWrite {
  key: Uint8Array | string;
  /** Omit or pass `null` to delete the key. */
  value?: Uint8Array | string | null;
  headers?: Record<string, string> | Headers;
  expect?: bigint;
  ttlSecs?: number;
}

/** @deprecated A write of the older `client.kvBatch`; `KvStore.batch` takes {@link KvWrite}. */
export interface KvBatchWrite extends KvWrite {
  /** The KV store, the same in every write of a batch. */
  kv: string;
}

export interface KvScanOptions {
  start?: Uint8Array | string;
  end?: Uint8Array | string;
  limit?: number;
  /** Allow serving the scan from any in-sync or async read replica. */
  stale?: boolean;
}

export interface KvScanResult {
  items: Array<{ key: Uint8Array; keyText(): string; entry: KvValue }>;
  more: boolean;
}


export interface DeliveredMessage extends Delivered {
  text(): string;
  header(name: string): string | undefined;
  respond(payload?: Uint8Array | string, opts?: PublishOptions): boolean;
  deadLetter(): DeadLetterMeta | null;
}

export interface PeekedQueueMessage extends PeekedMessage {
  text(): string;
  json<T = unknown>(): T;
  header(name: string): string | undefined;
  headersOf(name: string): string[];
  readonly contentType: string | undefined;
  deadLetter(): DeadLetterMeta | null;
}

export interface PeekOptions {
  after?: bigint | number;
  before?: bigint | number;
  limit?: number;
  subject?: string;
  newestFirst?: boolean;
  includePayload?: boolean;
}

export interface PeekResult {
  first: bigint;
  last: bigint;
  total: bigint;
  bytes: bigint;
  more: boolean;
  messages: PeekedQueueMessage[];
}

export interface DeleteResult {
  deleted: bigint;
  freedBytes: bigint;
}

export interface PurgeOptions {
  beforeSeq?: bigint | number;
  subject?: string;
  all?: boolean;
  limit?: number;
}

export interface PurgeResult {
  deleted: bigint;
  freedBytes: bigint;
  more: boolean;
}

export interface RequeueOptions {
  targetQueue?: string;
  targetSubject?: string;
  keep?: boolean;
  subject?: string;
  limit?: number;
}

export interface RequeueResult {
  requeued: bigint;
  deleted: bigint;
  skipped: bigint;
  more: boolean;
  errors: RequeueError[];
}

export type Delivery =
  | { kind: 'missed'; from: bigint; to: bigint }
  | { kind: 'message'; message: DeliveredMessage };

/** Handle to a named queue consumer. */
export class Consumer {
  private maxBatch = 64;
  private startFromNew = false;
  private subjectFilter = '';
  private buffered: Delivery[] = [];

  constructor(
    private client: Client,
    readonly queue: string,
    readonly name: string,
  ) {}

  /** Messages to lease per fetch. */
  batch(size: number): this {
    this.maxBatch = Math.max(1, size);
    return this;
  }

  /** If this consumer does not exist yet, start after messages already in the queue. */
  fromNew(): this {
    this.startFromNew = true;
    return this;
  }

  /** Deliver only messages matching `pattern` (`*` / final `>`); fixed on consumer creation. */
  filter(pattern: string): this {
    this.subjectFilter = pattern;
    return this;
  }

  /** Wait up to `waitMs` milliseconds for the next delivery, or return `null` on timeout. */
  async poll(waitMs = 1000): Promise<Delivery | null> {
    const next = this.buffered.shift();
    if (next) return next;
    const reply = await this.client.queueRequest(this.queue, {
      op: 'fetch',
      consumer: this.name,
      max: this.maxBatch,
      waitMs: Math.max(0, Math.round(waitMs)),
      fromNew: this.startFromNew,
      filter: this.subjectFilter,
    });
    if (reply.kind !== 'messages') throw new QueueError('unexpected reply', 0);
    if (reply.missed) {
      this.buffered.push({ kind: 'missed', from: reply.missed[0], to: reply.missed[1] });
    }
    for (const m of reply.messages) {
      this.buffered.push({ kind: 'message', message: this.client.wrapDelivered(m) });
    }
    return this.buffered.shift() ?? null;
  }

  /**
   * Acknowledge delivered sequences. By default updates the consumer floor in
   * memory and persists asynchronously; set `opts.sync` to persist and
   * `fdatasync` the floor across in-sync replicas before resolving.
   */
  async ack(seqs: bigint[], opts?: { sync?: boolean }): Promise<void> {
    if (seqs.length === 0) return;
    const reply = await this.client.queueRequest(this.queue, {
      op: 'ack',
      consumer: this.name,
      seqs,
      sync: opts?.sync,
    });
    if (reply.kind !== 'ok') throw new QueueError('unexpected reply', 0);
  }

  /** Negatively acknowledge leased sequences for redelivery after `opts.delay` ms (default 0). */
  async nack(seqs: bigint[], opts?: { delay?: number }): Promise<void> {
    if (seqs.length === 0) return;
    const reply = await this.client.queueRequest(this.queue, {
      op: 'nack',
      consumer: this.name,
      seqs,
      delayMs: Math.max(0, Math.round(opts?.delay ?? 0)),
    });
    if (reply.kind !== 'ok') throw new QueueError('unexpected reply', 0);
  }

  /** Extend the ack lease on in-progress sequences by `opts.lease` ms (0/omitted: queue default). */
  async extend(seqs: bigint[], opts?: { lease?: number }): Promise<void> {
    if (seqs.length === 0) return;
    const reply = await this.client.queueRequest(this.queue, {
      op: 'extend',
      consumer: this.name,
      seqs,
      extendMs: Math.max(0, Math.round(opts?.lease ?? 0)),
    });
    if (reply.kind !== 'ok') throw new QueueError('unexpected reply', 0);
  }

  /**
   * Periodically extend the ack lease on one or more in-progress sequences in
   * the background until the returned `MessageLease` is disposed or `stop()` is called.
   */
  keepAlive(seqs: bigint | readonly bigint[], opts?: KeepAliveOptions): MessageLease {
    const list = typeof seqs === 'bigint' ? [seqs] : [...seqs];
    let stopped = list.length === 0;
    const lease = Math.max(1_000, Math.min(3_600_000, Math.round(opts?.leaseMs ?? 30_000)));
    const interval = Math.max(50, Math.round(opts?.intervalMs ?? Math.max(250, Math.floor(lease / 3))));
    let timer: ReturnType<typeof setInterval> | null = null;
    let inFlight = false;

    const stop = () => {
      if (stopped) return;
      stopped = true;
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };

    if (!stopped) {
      timer = setInterval(() => {
        if (stopped || inFlight) return;
        inFlight = true;
        this.extend(list, { lease })
          .catch((err) => {
            if (err instanceof ClosedError) {
              stop();
              return;
            }
            opts?.onError?.(err);
          })
          .finally(() => {
            inFlight = false;
          });
      }, interval);
      (timer as { unref?: () => void }).unref?.();
    }

    return {
      stop,
      get stopped() {
        return stopped;
      },
      [Symbol.dispose]: stop,
      async [Symbol.asyncDispose]() {
        stop();
      },
    };
  }

  /** Pause deliveries for this consumer on its queue. */
  pause(): Promise<ConsumerInfo | null> {
    return this.client._consumerPauseAction(this.queue, this.name, 'pause');
  }

  /** Resume deliveries for this consumer on its queue. */
  resume(): Promise<ConsumerInfo | null> {
    return this.client._consumerPauseAction(this.queue, this.name, 'resume');
  }

  /** Update live controls (`paused`, `rateLimit`, `maxInFlight`) for this consumer. */
  setControls(controls: QueueControls): Promise<ConsumerInfo | null> {
    return this.client._setConsumerControls(this.queue, this.name, controls);
  }

  /** Delete (forget) this consumer's state from its queue. */
  delete(): Promise<boolean> {
    return this.client._deleteConsumer(this.queue, this.name);
  }
}

function toBigIntSeq(v: bigint | number): bigint {
  return typeof v === 'bigint' ? v : BigInt(Math.trunc(v));
}

function assertQueueSeg(what: string, value: string): void {
  if (!value || value.includes('/') || value.includes('?') || value.includes('#')) {
    throw new TypeError(`invalid ${what} name '${value}'`);
  }
}

/** Handle to one SQL database, from `client.db(name)`. */
export class DatabaseHandle {
  constructor(
    private readonly client: Client,
    readonly name: string,
  ) {}

  /**
   * Run SQL on this database, routed directly to its primary (or round-robin
   * across voters & read replicas when `opts.stale` is true and no `session`
   * is open). Pass values as `$1`, `$2`, … parameters, or use bind`…`.
   */
  sql(query: string | Bound, values?: readonly SqlParam[], opts?: SqlOptions): Promise<SqlAnswer> {
    return this.client._sql(this.name, query, values, opts);
  }

  /** Run read-only SQL that may read slightly stale data from any replica. */
  sqlStale(query: string | Bound, values?: readonly SqlParam[], opts?: { minLsn?: number | bigint }): Promise<SqlAnswer> {
    return this.sql(query, values, { stale: true, minLsn: opts?.minLsn });
  }

  /**
   * Stream row batches (~512 KiB per wire frame; oversized single rows arrive
   * as 1-row batches). Breaking out of `for await` or calling
   * `stream.cancel()` sends `T_SQL_CANCEL`.
   */
  sqlStream(query: string | Bound, values?: readonly SqlParam[], opts?: SqlOptions): SqlStream {
    return this.client._sqlStream(this.name, query, values, opts);
  }

  /** Stream row batches of read-only SQL that may read slightly stale data from any replica. */
  sqlStreamStale(query: string | Bound, values?: readonly SqlParam[], opts?: { minLsn?: number | bigint }): SqlStream {
    return this.sqlStream(query, values, { stale: true, minLsn: opts?.minLsn });
  }

  /** Inspect live outbox backlog, lane delivery metrics, and recent drops for this database. */
  async outboxStatus(): Promise<OutboxStatus> {
    const answer = await this.client.adminRequest('GET', `/databases/${pathSegment(this.name)}/outbox`);
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    return parseOutboxStatus((answer.json() ?? {}) as Record<string, unknown>);
  }

  /** Inspect live `CREATE SYNC` status and schema compatibility diagnostics for this database. */
  async syncsStatus(): Promise<SyncsStatus> {
    const answer = await this.client.adminRequest('GET', `/databases/${pathSegment(this.name)}/syncs`);
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    return parseSyncsStatus((answer.json() ?? {}) as Record<string, unknown>);
  }

  /** Wait until this database's outbox drains through `opts.lsn` (or current LSN). */
  async waitOutbox(opts?: WaitOutboxOptions): Promise<WaitOutboxResult> {
    const timeoutMs = opts?.timeoutMs !== undefined ? opts.timeoutMs + 5_000 : undefined;
    const answer = await this.client.adminRequest(
      'POST',
      `/databases/${pathSegment(this.name)}/outbox/wait`,
      serializeWaitOutbox(opts),
      timeoutMs,
    );
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    return parseWaitOutboxResult((answer.json() ?? {}) as Record<string, unknown>);
  }

  /** Wait until a named `CREATE SYNC` catches up through `opts.lsn` (or current LSN). */
  async waitSync(sync: string, opts?: WaitSyncOptions): Promise<WaitOutboxResult> {
    const timeoutMs = opts?.timeoutMs !== undefined ? opts.timeoutMs + 5_000 : undefined;
    const answer = await this.client.adminRequest(
      'POST',
      `/databases/${pathSegment(this.name)}/syncs/${pathSegment(sync)}/wait`,
      serializeWaitSync(opts),
      timeoutMs,
    );
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    return parseWaitOutboxResult((answer.json() ?? {}) as Record<string, unknown>);
  }
}

/**
 * Handle to one schedule: create or update it, inspect it, pause and resume it,
 * run it now, or delete it. From `client.schedule(name)`.
 */
export class ScheduleHandle {
  constructor(
    private readonly client: Client,
    readonly name: string,
  ) {}

  private get path(): string {
    return `/schedules/${pathSegment(this.name)}`;
  }

  /**
   * Create the schedule, or update its settings if they differ (requires
   * namespace `admin` role): the cluster publishes to its subject once per
   * tick (interval or cron), from one node.
   */
  async ensure(spec: ScheduleSpec): Promise<AppliedSchedule> {
    const answer = await this.client.adminRequest('PUT', this.path, serializeSchedule(spec));
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as Record<string, unknown>;
    return {
      applied: parseApplied(data.applied),
      schedule: parseScheduleInfo((data.schedule ?? {}) as Record<string, unknown>),
    };
  }

  /** The schedule's settings and state (`null` if it does not exist). */
  async info(): Promise<ScheduleInfo | null> {
    const answer = await this.client.adminRequest('GET', this.path);
    if (answer.ok) return parseScheduleInfo(answer.json() as Record<string, unknown>);
    if (answer.status === 404) return null;
    throw new ResourceError(answer.status, extractAnswerError(answer));
  }

  /** Pause the schedule (requires namespace `admin` role). */
  pause(): Promise<ScheduleInfo> {
    return this.action('pause');
  }

  /** Resume the paused schedule from its next tick (requires namespace `admin` role). */
  resume(): Promise<ScheduleInfo> {
    return this.action('resume');
  }

  /** Publish the schedule's message now, outside its ticks (read-write access). */
  run(): Promise<ScheduleInfo> {
    return this.action('run');
  }

  /** Delete the schedule (requires namespace `admin` role): `false` if it did not exist. */
  async delete(): Promise<boolean> {
    const answer = await this.client.adminRequest('DELETE', this.path);
    if (answer.ok) return true;
    if (answer.status === 404) return false;
    throw new ResourceError(answer.status, extractAnswerError(answer));
  }

  private async action(action: 'pause' | 'resume' | 'run'): Promise<ScheduleInfo> {
    const answer = await this.client.adminRequest('POST', `${this.path}/${action}`);
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    return parseScheduleInfo(answer.json() as Record<string, unknown>);
  }
}

/** Handle to one queue for inspection, purge, DLQ requeue, and live controls. */
export class QueueHandle {
  constructor(
    private readonly client: Client,
    readonly name: string,
  ) {}

  info(): Promise<QueueInfo | null> {
    assertQueueSeg('queue', this.name);
    return this.client.getQueue(this.name);
  }

  peek(opts?: PeekOptions): Promise<PeekResult> {
    return this.client._queuePeek(this.name, opts);
  }

  get(seq: bigint | number): Promise<PeekedQueueMessage | null> {
    return this.client._queueGet(this.name, toBigIntSeq(seq));
  }

  delete(seq: bigint | number): Promise<DeleteResult> {
    return this.deleteMany([seq]);
  }

  deleteMany(seqs: readonly (bigint | number)[]): Promise<DeleteResult> {
    return this.client._queueDelete(this.name, seqs.map(toBigIntSeq));
  }

  purge(opts?: PurgeOptions): Promise<PurgeResult> {
    return this.client._queuePurge(this.name, opts);
  }

  requeue(seqs: readonly (bigint | number)[], opts?: RequeueOptions): Promise<RequeueResult> {
    return this.client._queueRequeue(this.name, seqs.map(toBigIntSeq), false, opts);
  }

  requeueAll(opts?: RequeueOptions): Promise<RequeueResult> {
    return this.client._queueRequeue(this.name, [], true, opts);
  }

  setControls(controls: QueueControls): Promise<QueueInfo> {
    return this.client._setQueueControls(this.name, controls);
  }

  pause(): Promise<QueueInfo> {
    return this.client._queuePauseAction(this.name, 'pause');
  }

  resume(): Promise<QueueInfo> {
    return this.client._queuePauseAction(this.name, 'resume');
  }

  /** Open a named consumer of this queue. Clients using the same name share its messages. */
  consumer(name: string): Consumer {
    return new Consumer(this.client, this.name, name);
  }

  /** @deprecated Use `consumer(name).setControls(…)`. */
  setConsumerControls(consumer: string, controls: QueueControls): Promise<ConsumerInfo | null> {
    return this.consumer(consumer).setControls(controls);
  }

  /** @deprecated Use `consumer(name).pause()`. */
  pauseConsumer(consumer: string): Promise<ConsumerInfo | null> {
    return this.consumer(consumer).pause();
  }

  /** @deprecated Use `consumer(name).resume()`. */
  resumeConsumer(consumer: string): Promise<ConsumerInfo | null> {
    return this.consumer(consumer).resume();
  }

  /** @deprecated Use `consumer(name).delete()`. */
  deleteConsumer(consumer: string): Promise<boolean> {
    return this.consumer(consumer).delete();
  }
}

export interface KeepAliveOptions {
  /** Lease duration requested on each renewal in ms (default: 30_000, clamped to `[1_000, 3_600_000]`). */
  leaseMs?: number;
  /** Renewal cadence in ms (default: `Math.max(250, Math.floor(lease / 3))`). */
  intervalMs?: number;
  /** Optional callback invoked if a background `extend` fails. */
  onError?: (err: unknown) => void;
}

export interface MessageLease extends Disposable, AsyncDisposable {
  /** Stop renewing the lease immediately (idempotent). */
  stop(): void;
  /** True once `stop()` or disposal has been called. */
  readonly stopped: boolean;
}

export interface KvIncrOptions {
  /** Time to live in seconds (`0`: forever; omitted: KV store default). Same rule as `put`. */
  ttlSecs?: number;
  /** Force an immediate WAL `fdatasync` on leader and every in-sync replica before confirming. */
  sync?: boolean;
}

export interface KvIncrResult {
  value: bigint;
  version: bigint;
}

const I64_MIN = -(1n << 63n);
const I64_MAX = (1n << 63n) - 1n;

function toSignedI64(delta: number | bigint): bigint {
  if (typeof delta === 'bigint') {
    if (delta < I64_MIN || delta > I64_MAX) throw new RangeError('delta does not fit in a signed 64-bit integer');
    return delta;
  }
  if (!Number.isSafeInteger(delta)) throw new RangeError('delta must be a safe integer or bigint');
  return BigInt(delta);
}

/** Handle to one KV store in the client's namespace. */
export class KvStore {
  constructor(
    private client: Client,
    readonly name: string,
  ) {}

  async get(key: Uint8Array | string, opts?: { stale?: boolean }): Promise<KvValue | null> {
    const k = typeof key === 'string' ? utf8.encode(key) : key;
    const reply = await this.client.kvRequest(this.name, { op: 'get', key: k, stale: opts?.stale }, Boolean(opts?.stale));
    if (reply.kind !== 'value') throw new KvError('unexpected reply', 0);
    return reply.entry ? wrapKvEntry(reply.entry) : null;
  }

  getStale(key: Uint8Array | string): Promise<KvValue | null> {
    return this.get(key, { stale: true });
  }

  async put(key: Uint8Array | string, value: Uint8Array | string, opts?: KvPutOptions): Promise<bigint> {
    const k = typeof key === 'string' ? utf8.encode(key) : key;
    const v = typeof value === 'string' ? utf8.encode(value) : value;
    const h = opts?.headers;
    const headers = !h ? EMPTY_HEADERS : Array.isArray(h) ? h : Object.entries(h);
    const reply = await this.client.kvRequest(
      this.name,
      { op: 'put', key: k, headers, value: v, expect: opts?.expect, ttl: wholeSecs('ttlSecs', opts?.ttlSecs), sync: opts?.sync },
      false,
    );
    if (reply.kind !== 'version') throw new KvError('unexpected reply', 0);
    return reply.version;
  }

  async delete(key: Uint8Array | string, opts?: KvDeleteOptions): Promise<bigint> {
    const k = typeof key === 'string' ? utf8.encode(key) : key;
    const reply = await this.client.kvRequest(
      this.name,
      { op: 'delete', key: k, expect: opts?.expect, sync: opts?.sync },
      false,
    );
    if (reply.kind !== 'version') throw new KvError('unexpected reply', 0);
    return reply.version;
  }

  /**
   * Atomically add `delta` (default `1`) to a UTF-8 decimal 64-bit integer at `key`.
   * Missing or expired keys start at `0`. `ttl` follows the same rule as `put`.
   */
  async incr(key: Uint8Array | string, delta: number | bigint = 1, opts?: KvIncrOptions): Promise<KvIncrResult> {
    const d = toSignedI64(delta);
    const k = typeof key === 'string' ? utf8.encode(key) : key;
    const reply = await this.client.kvRequest(
      this.name,
      { op: 'incr', key: k, delta: d, ttl: wholeSecs('ttlSecs', opts?.ttlSecs), sync: opts?.sync },
      false,
    );
    if (reply.kind !== 'incr') throw new KvError('unexpected reply', 0);
    return { value: reply.value, version: reply.version };
  }

  /**
   * Atomically subtract `delta` (default `1`) from a UTF-8 decimal 64-bit integer at `key`.
   * Missing or expired keys start at `0`. `ttl` follows the same rule as `put`.
   */
  async decr(key: Uint8Array | string, delta: number | bigint = 1, opts?: KvIncrOptions): Promise<KvIncrResult> {
    const d = toSignedI64(delta);
    if (d === I64_MIN) throw new RangeError('delta overflow');
    return this.incr(key, -d, opts);
  }

  async scan(opts: KvScanOptions = {}): Promise<KvScanResult> {
    const start = opts.start === undefined ? EMPTY_BYTES : typeof opts.start === 'string' ? utf8.encode(opts.start) : opts.start;
    const end = opts.end === undefined ? EMPTY_BYTES : typeof opts.end === 'string' ? utf8.encode(opts.end) : opts.end;
    const limit = opts.limit ?? 1000;
    const reply = await this.client.kvRequest(
      this.name,
      { op: 'scan', start, end, limit, stale: opts.stale },
      Boolean(opts.stale),
    );
    if (reply.kind !== 'entries') throw new KvError('unexpected reply', 0);
    return {
      more: reply.more,
      items: reply.items.map(({ key, entry }) => ({
        key,
        keyText: () => text.decode(key),
        entry: wrapKvEntry(entry),
      })),
    };
  }

  scanStale(opts: Omit<KvScanOptions, 'stale'> = {}): Promise<KvScanResult> {
    return this.scan({ ...opts, stale: true });
  }

  /** Write or delete several keys atomically: all of the writes happen or none. Returns the version of each. */
  batch(writes: readonly KvWrite[], opts?: { sync?: boolean }): Promise<bigint[]> {
    return this.client._kvBatch(this.name, writes, opts);
  }
}

/** @deprecated The older name of {@link KvStore}. */
export const Kv = KvStore;
/** @deprecated The older name of {@link KvStore}. */
export type Kv = KvStore;

class WrappedKvValue implements KvValue {
  readonly version: bigint;
  private readonly _timeMs: number;
  private _timeDate?: Date;
  readonly headers: Headers;
  readonly value: Uint8Array;

  constructor(entry: KvEntry) {
    this.version = entry.version;
    this._timeMs = entry instanceof DecodedKvEntry ? entry._timeMs : entry.time.getTime();
    this.headers = entry.headers;
    this.value = entry.value;
  }

  get time(): Date {
    return (this._timeDate ??= new Date(this._timeMs));
  }

  static {
    const desc = Object.getOwnPropertyDescriptor(WrappedKvValue.prototype, 'time');
    if (desc) Object.defineProperty(WrappedKvValue.prototype, 'time', { ...desc, enumerable: true });
  }

  text(): string {
    return text.decode(this.value);
  }

  json<T = unknown>(): T {
    return JSON.parse(text.decode(this.value)) as T;
  }
}

function wrapKvEntry(entry: KvEntry): KvValue {
  return new WrappedKvValue(entry);
}

/** Generic HTTP-shaped reply used by namespace admin requests (`T_ADMIN_RESP`). */
export interface AdminAnswer {
  status: number;
  body: Uint8Array;
  /** A 2xx status. */
  ok: boolean;
  text(): string;
  json(): any;
}

interface SearchPending {
  resolve: (body: Uint8Array) => void;
  reject: (err: Error) => void;
  chunks?: Uint8Array[];
}

function dispatchSearchChunk(
  id: number,
  flags: number,
  body: Uint8Array,
  pending: Map<number, SearchPending>,
): void {
  const w = pending.get(id);
  if (!w) return;
  if (!w.chunks) w.chunks = [];
  w.chunks.push(body);
  if ((flags & SEARCH_CHUNK_FINAL) !== 0) {
    pending.delete(id);
    const parts = w.chunks;
    if (parts.length === 1) {
      w.resolve(parts[0]!);
    } else {
      let total = 0;
      for (const p of parts) total += p.length;
      const joined = new Uint8Array(total);
      let off = 0;
      for (const p of parts) {
        joined.set(p, off);
        off += p.length;
      }
      w.resolve(joined);
    }
  }
}

export type ResourceApplied = 'created' | 'updated' | 'unchanged';
export type ResourceTier = 'durable' | 'memory';
export type KvStoreWhenFull = 'reject' | 'evict';
export type ReadReplicasSetting = number | 'all';

/**
 * Replication needs no setting: copies follow the eligible nodes. `tolerance`
 * (node failures to survive, `1` or `2`) and `readReplicas` default to the
 * namespace's, else `1` and none, and are refused when the nodes cannot hold them.
 */
export interface EnsureKvStoreOptions {
  tier?: ResourceTier;
  tolerance?: number;
  readReplicas?: ReadReplicasSetting;
  ttlSecs?: number;
  maxBytes?: number;
  whenFull?: KvStoreWhenFull;
  publishTo?: string | null;
}

export interface KvStoreInfo {
  name: string;
  tier: ResourceTier;
  /** Set on the KV store itself (`null`: inherited). */
  tolerance: number | null;
  /** Set on the KV store itself (`null`: inherited). */
  readReplicas: ReadReplicasSetting | null;
  ttlSecs: number;
  maxBytes: number;
  whenFull: KvStoreWhenFull;
  publishTo: string | null;
  createdAt: Date;
  createdBy: string;
}

export interface AppliedKvStore {
  applied: ResourceApplied;
  kvStore: KvStoreInfo;
  /** @deprecated The older name of `kvStore`. */
  kv: KvStoreInfo;
}

/** @deprecated The older name of {@link KvStoreWhenFull}. */
export type KvWhenFull = KvStoreWhenFull;
/** @deprecated The older name of {@link EnsureKvStoreOptions}. */
export type EnsureKvOptions = EnsureKvStoreOptions;
/** @deprecated The older name of {@link KvStoreInfo}. */
export type KvInfo = KvStoreInfo;
/** @deprecated The older name of {@link AppliedKvStore}. */
export type AppliedKv = AppliedKvStore;

export interface RateLimit {
  /** Maximum deliveries per interval (`0`: unlimited). */
  max: number;
  /** Window duration in milliseconds (must be `>= 1` when `max > 0`). */
  perMs: number;
  /** Token bucket burst capacity (default/`0`: `max`). */
  burst?: number;
}

export interface QueueControls {
  paused?: boolean;
  /** `null` clears the rate limit back to unlimited. */
  rateLimit?: RateLimit | null;
  /** `0` clears the max in-flight cap back to unlimited. */
  maxInFlight?: number;
}

export type QueueHealth = 'in_sync' | 'catching_up' | 'no_leader' | (string & {});

export interface ConsumerInfo {
  name: string;
  filter: string;
  acked: number;
  lag: number;
  leased: number;
  delayed: number;
  deadLettered: number;
  oldestLeased: number | null;
  paused: boolean;
  rateLimit: RateLimit | null;
  maxInFlight: number;
  activeFetchers: number;
  lastActiveAt: Date | null;
}

export interface EnsureQueueOptions {
  subjects: readonly string[];
  tier?: ResourceTier;
  tolerance?: number;
  maxBytes?: number;
  maxAgeSecs?: number;
  ackWaitSecs?: number;
  latestPerSubject?: boolean;
  maxDeliveries?: number;
  deadLetterSubject?: string | null;
  paused?: boolean;
  rateLimit?: RateLimit | null;
  maxInFlight?: number;
}

export interface QueueInfo {
  name: string;
  subjects: string[];
  tier: ResourceTier;
  /** Set on the queue itself (`null`: inherited). */
  tolerance: number | null;
  maxBytes: number;
  maxAgeSecs: number;
  ackWaitSecs: number;
  latestPerSubject: boolean;
  maxDeliveries: number;
  deadLetterSubject: string;
  createdAt: Date;
  createdBy: string;
  health: QueueHealth;
  /** False when the node answering lacked live shard stats for this queue. */
  statsAvailable: boolean;
  messages: number;
  bytes: number;
  first: number;
  last: number;
  paused: boolean;
  rateLimit: RateLimit | null;
  maxInFlight: number;
  consumers: ConsumerInfo[];
}

export interface AppliedQueue {
  applied: ResourceApplied;
  queue: QueueInfo;
}

export interface EnsureDatabaseOptions {
  tolerance?: number;
  readReplicas?: ReadReplicasSetting;
  /** Whether this database participates in cluster-wide continuous backups (`undefined`: keep existing or default `true`). */
  backup?: boolean;
}

export interface DatabaseInfo {
  name: string;
  /** Set on the database itself (`null`: inherited). */
  tolerance: number | null;
  /** Set on the database itself (`null`: inherited). */
  readReplicas: ReadReplicasSetting | null;
  /** Whether continuous backups are enabled for this database. */
  backup: boolean;
  views?: boolean;
  createdAt: Date;
  createdBy: string;
}

export interface AppliedDatabase {
  applied: ResourceApplied;
  database: DatabaseInfo;
}

export interface EnsureCatalogOptions {
  tolerance?: number;
  readReplicas?: ReadReplicasSetting;
}

export interface CatalogInfo {
  name: string;
  /** Set on the catalog itself (`null`: inherited). */
  tolerance: number | null;
  /** Set on the catalog itself (`null`: inherited). */
  readReplicas: ReadReplicasSetting | null;
  createdAt: Date;
  createdBy: string;
}

export interface AppliedCatalog {
  applied: ResourceApplied;
  catalog: CatalogInfo;
}

export interface OutboxLaneStatus {
  kind: string;
  target: string;
  targetDb?: string;
  targetSync?: string;
  inFlight: number;
  retrying: number;
  pending: boolean;
  waitingS: number;
  delivered: number;
  dropped: number;
  lastLsn: number;
  lastRemoteLsn?: number;
  lastError: string;
  lastDropError: string;
}

export interface OutboxDrop {
  lsn: number;
  lane: string;
  docId?: string;
  error: string;
  at: Date;
}

export interface OutboxStatus {
  database: string;
  lsn: number;
  pending: number;
  waiting: number;
  waitingS: number;
  oldestPendingLsn?: number;
  scannedLsn: number;
  drainedLsn: number;
  dropped: number;
  error?: string;
  dropError?: string;
  lanes: OutboxLaneStatus[];
  recentDrops: OutboxDrop[];
}

export interface WaitOutboxOptions {
  lsn?: number | bigint;
  target?: string;
  follow?: boolean;
  timeoutMs?: number;
}

export interface FollowedOutboxResult {
  database: string;
  reached: boolean;
  timedOut: boolean;
  lsn: number;
  targetLsn: number;
  drainedLsn: number;
  pending: number;
  dropped: number;
  error?: string;
}

export interface WaitOutboxResult {
  reached: boolean;
  timedOut: boolean;
  lsn: number;
  targetLsn: number;
  drainedLsn: number;
  pending: number;
  dropped: number;
  error?: string;
  followed: FollowedOutboxResult[];
}

export interface WaitSyncOptions {
  lsn?: number | bigint;
  follow?: boolean;
  timeoutMs?: number;
}

export interface SyncDep {
  table: string;
  via: string;
}

export interface SyncColumn {
  name: string;
  type: string;
  nullable: boolean;
  typeOverride?: string;
}

export interface SyncTargetStatus {
  exists: boolean;
  health: string;
  documents: number;
  schemaVersion: number;
  reindexing: boolean;
  unfitDocuments: number;
}

export interface SyncDiagnostic {
  level: 'warning' | 'error' | string;
  code: string;
  field?: string;
  message: string;
}

export interface SyncStatus {
  name: string;
  targetKind: string;
  target: string;
  catalog?: string;
  collection?: string;
  rootTable: string;
  alias: string;
  filter?: string;
  deps: SyncDep[];
  columns: SyncColumn[];
  trackedRoots: number;
  trackedDocuments: number;
  lane?: OutboxLaneStatus;
  targetStatus?: SyncTargetStatus;
  diagnostics: SyncDiagnostic[];
  ok: boolean;
}

export interface SyncsStatus {
  database: string;
  lsn: number;
  syncs: SyncStatus[];
}


function parseReadReplicas(v: unknown): ReadReplicasSetting | null {
  if (v === 'all') return 'all';
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    if (v.toLowerCase() === 'all') return 'all';
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function parseTolerance(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function parseApplied(v: unknown): ResourceApplied {
  return v === 'created' || v === 'updated' || v === 'unchanged' ? v : 'unchanged';
}

function parseKvInfo(raw: Record<string, unknown>): KvStoreInfo {
  return {
    name: String(raw.name ?? ''),
    tier: raw.tier === 'memory' ? 'memory' : 'durable',
    tolerance: parseTolerance(raw.tolerance),
    readReplicas: parseReadReplicas(raw.readReplicas),
    ttlSecs: Number(raw.ttlSecs ?? 0),
    maxBytes: Number(raw.maxBytes ?? 0),
    whenFull: raw.whenFull === 'evict' ? 'evict' : 'reject',
    publishTo: typeof raw.publishTo === 'string' && raw.publishTo.length > 0 ? raw.publishTo : null,
    createdAt: parseTimestamp(raw.createdAt),
    createdBy: String(raw.createdBy ?? ''),
  };
}

function serializeRateLimit(limit: RateLimit): Record<string, unknown> {
  const out: Record<string, unknown> = {
    max: Math.max(0, Math.trunc(limit.max)),
    perMs: Math.max(0, Math.trunc(limit.perMs)),
  };
  if (limit.burst !== undefined) out.burst = Math.max(0, Math.trunc(limit.burst));
  return out;
}

function serializeQueueControls(controls: QueueControls): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (controls.paused !== undefined) out.paused = Boolean(controls.paused);
  if (controls.rateLimit !== undefined) {
    out.rateLimit = controls.rateLimit === null ? null : serializeRateLimit(controls.rateLimit);
  }
  if (controls.maxInFlight !== undefined) out.maxInFlight = Math.max(0, Math.trunc(controls.maxInFlight));
  return out;
}

function parseRateLimit(raw: unknown): RateLimit | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const max = Number(r.max ?? 0);
  const perMs = Number(r.perMs ?? 0);
  if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(perMs) || perMs <= 0) return null;
  const burst = Number(r.burst ?? 0);
  return Number.isFinite(burst) && burst > 0 ? { max, perMs, burst } : { max, perMs };
}

function parseConsumerInfo(raw: Record<string, unknown>): ConsumerInfo {
  const oldestRaw = raw.oldestLeased;
  const oldestLeased = oldestRaw === null || oldestRaw === undefined ? null : Number(oldestRaw);
  return {
    name: String(raw.name ?? ''),
    filter: typeof raw.filter === 'string' ? raw.filter : '',
    acked: Number(raw.acked ?? 0),
    lag: Number(raw.lag ?? 0),
    leased: Number(raw.leased ?? 0),
    delayed: Number(raw.delayed ?? 0),
    deadLettered: Number(raw.deadLettered ?? 0),
    oldestLeased: oldestLeased !== null && Number.isFinite(oldestLeased) ? oldestLeased : null,
    paused: Boolean(raw.paused),
    rateLimit: parseRateLimit(raw.rateLimit),
    maxInFlight: Number(raw.maxInFlight ?? 0),
    activeFetchers: Number(raw.activeFetchers ?? 0),
    lastActiveAt: parseOptTimestamp(raw.lastActiveAt),
  };
}

function parseConsumerControlsReply(raw: Record<string, unknown>): ConsumerInfo | null {
  if (raw.found === false || raw.consumer === null) return null;
  if (raw.consumer && typeof raw.consumer === 'object') {
    return parseConsumerInfo(raw.consumer as Record<string, unknown>);
  }
  if (typeof raw.name === 'string') return parseConsumerInfo(raw);
  return null;
}

function parseQueueHealth(raw: unknown): QueueHealth {
  return typeof raw === 'string' && raw.length > 0 ? (raw as QueueHealth) : 'in_sync';
}

function wrapPeekedMessage(m: PeekedMessage): PeekedQueueMessage {
  const header = (name: string): string | undefined => {
    const lower = name.toLowerCase();
    return m.headers.find(([n]) => n.toLowerCase() === lower)?.[1];
  };
  const headersOf = (name: string): string[] => {
    const lower = name.toLowerCase();
    const out: string[] = [];
    for (const [k, v] of m.headers) {
      if (k.toLowerCase() === lower) out.push(v);
    }
    return out;
  };
  return {
    ...m,
    text: () => text.decode(m.payload),
    json: <T = unknown>() => JSON.parse(text.decode(m.payload)) as T,
    header,
    headersOf,
    get contentType() {
      return header('content-type');
    },
    deadLetter: () => parseDeadLetterHeaders(m.headers),
  };
}

function parseQueueInfo(raw: Record<string, unknown>): QueueInfo {
  return {
    name: String(raw.name ?? ''),
    subjects: Array.isArray(raw.subjects) ? raw.subjects.map(String) : [],
    tier: raw.tier === 'memory' ? 'memory' : 'durable',
    tolerance: parseTolerance(raw.tolerance),
    maxBytes: Number(raw.maxBytes ?? 0),
    maxAgeSecs: Number(raw.maxAgeSecs ?? 0),
    ackWaitSecs: Number(raw.ackWaitSecs ?? 30),
    latestPerSubject: Boolean(raw.latestPerSubject),
    maxDeliveries: Number(raw.maxDeliveries ?? 0),
    deadLetterSubject: typeof raw.deadLetterSubject === 'string' ? raw.deadLetterSubject : '',
    createdAt: parseTimestamp(raw.createdAt),
    createdBy: String(raw.createdBy ?? ''),
    health: parseQueueHealth(raw.health),
    statsAvailable: typeof raw.statsAvailable === 'boolean' ? raw.statsAvailable : raw.messages !== undefined,
    messages: Number(raw.messages ?? 0),
    bytes: Number(raw.bytes ?? 0),
    first: Number(raw.first ?? 0),
    last: Number(raw.last ?? 0),
    paused: Boolean(raw.paused),
    rateLimit: parseRateLimit(raw.rateLimit),
    maxInFlight: Number(raw.maxInFlight ?? 0),
    consumers: Array.isArray(raw.consumers)
      ? raw.consumers
          .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .map(parseConsumerInfo)
      : [],
  };
}

function parseDatabaseInfo(raw: Record<string, unknown>): DatabaseInfo {
  const info: DatabaseInfo = {
    name: String(raw.name ?? ''),
    tolerance: parseTolerance(raw.tolerance),
    readReplicas: parseReadReplicas(raw.readReplicas),
    backup: typeof raw.backup === 'boolean' ? raw.backup : true,
    createdAt: parseTimestamp(raw.createdAt),
    createdBy: String(raw.createdBy ?? ''),
  };
  if (raw.views === true) info.views = true;
  return info;
}

function parseCatalogInfo(raw: Record<string, unknown>): CatalogInfo {
  return {
    name: String(raw.name ?? ''),
    tolerance: parseTolerance(raw.tolerance),
    readReplicas: parseReadReplicas(raw.readReplicas),
    createdAt: parseTimestamp(raw.createdAt),
    createdBy: String(raw.createdBy ?? ''),
  };
}

function lsnParam(lsn: number | bigint): number {
  if (typeof lsn === 'bigint') {
    if (lsn < 0n) throw new RangeError('lsn must be non-negative');
    return Number(lsn);
  }
  return lsn;
}

function serializeWaitOutbox(opts?: WaitOutboxOptions): string {
  const body: Record<string, unknown> = {};
  if (opts?.lsn !== undefined) body.lsn = lsnParam(opts.lsn);
  if (opts?.target !== undefined) body.target = opts.target;
  if (opts?.follow !== undefined) body.follow = Boolean(opts.follow);
  if (opts?.timeoutMs !== undefined) body.timeoutMs = opts.timeoutMs;
  return JSON.stringify(body);
}

function serializeWaitSync(opts?: WaitSyncOptions): string {
  const body: Record<string, unknown> = {};
  if (opts?.lsn !== undefined) body.lsn = lsnParam(opts.lsn);
  if (opts?.follow !== undefined) body.follow = Boolean(opts.follow);
  if (opts?.timeoutMs !== undefined) body.timeoutMs = opts.timeoutMs;
  return JSON.stringify(body);
}

function parseOutboxLane(raw: Record<string, unknown>): OutboxLaneStatus {
  const lane: OutboxLaneStatus = {
    kind: String(raw.kind ?? ''),
    target: String(raw.target ?? ''),
    inFlight: Number(raw.inFlight ?? 0),
    retrying: Number(raw.retrying ?? 0),
    pending: Boolean(raw.pending),
    waitingS: Number(raw.waitingS ?? 0),
    delivered: Number(raw.delivered ?? 0),
    dropped: Number(raw.dropped ?? 0),
    lastLsn: Number(raw.lastLsn ?? 0),
    lastError: String(raw.lastError ?? ''),
    lastDropError: String(raw.lastDropError ?? ''),
  };
  if (typeof raw.targetDb === 'string') lane.targetDb = raw.targetDb;
  if (typeof raw.targetSync === 'string') lane.targetSync = raw.targetSync;
  if (typeof raw.lastRemoteLsn === 'number') lane.lastRemoteLsn = raw.lastRemoteLsn;
  return lane;
}

function parseOutboxDrop(raw: Record<string, unknown>): OutboxDrop {
  const d: OutboxDrop = {
    lsn: Number(raw.lsn ?? 0),
    lane: String(raw.lane ?? ''),
    error: String(raw.error ?? ''),
    at: parseTimestamp(raw.at),
  };
  if (typeof raw.docId === 'string') d.docId = raw.docId;
  return d;
}

function parseOutboxStatus(raw: Record<string, unknown>): OutboxStatus {
  const out: OutboxStatus = {
    database: String(raw.database ?? ''),
    lsn: Number(raw.lsn ?? 0),
    pending: Number(raw.pending ?? 0),
    waiting: Number(raw.waiting ?? 0),
    waitingS: Number(raw.waitingS ?? 0),
    scannedLsn: Number(raw.scannedLsn ?? 0),
    drainedLsn: Number(raw.drainedLsn ?? 0),
    dropped: Number(raw.dropped ?? 0),
    lanes: Array.isArray(raw.lanes)
      ? raw.lanes.map((x) => parseOutboxLane((x ?? {}) as Record<string, unknown>))
      : [],
    recentDrops: Array.isArray(raw.recentDrops)
      ? raw.recentDrops.map((x) => parseOutboxDrop((x ?? {}) as Record<string, unknown>))
      : [],
  };
  if (typeof raw.oldestPendingLsn === 'number') out.oldestPendingLsn = raw.oldestPendingLsn;
  if (typeof raw.error === 'string') out.error = raw.error;
  if (typeof raw.dropError === 'string') out.dropError = raw.dropError;
  return out;
}

function parseFollowedOutbox(raw: Record<string, unknown>): FollowedOutboxResult {
  const f: FollowedOutboxResult = {
    database: String(raw.database ?? ''),
    reached: Boolean(raw.reached),
    timedOut: Boolean(raw.timedOut),
    lsn: Number(raw.lsn ?? 0),
    targetLsn: Number(raw.targetLsn ?? 0),
    drainedLsn: Number(raw.drainedLsn ?? 0),
    pending: Number(raw.pending ?? 0),
    dropped: Number(raw.dropped ?? 0),
  };
  if (typeof raw.error === 'string') f.error = raw.error;
  return f;
}

function parseWaitOutboxResult(raw: Record<string, unknown>): WaitOutboxResult {
  const res: WaitOutboxResult = {
    reached: Boolean(raw.reached),
    timedOut: Boolean(raw.timedOut),
    lsn: Number(raw.lsn ?? 0),
    targetLsn: Number(raw.targetLsn ?? 0),
    drainedLsn: Number(raw.drainedLsn ?? 0),
    pending: Number(raw.pending ?? 0),
    dropped: Number(raw.dropped ?? 0),
    followed: Array.isArray(raw.followed)
      ? raw.followed.map((x) => parseFollowedOutbox((x ?? {}) as Record<string, unknown>))
      : [],
  };
  if (typeof raw.error === 'string') res.error = raw.error;
  return res;
}

function parseSyncStatus(raw: Record<string, unknown>): SyncStatus {
  const deps: SyncDep[] = Array.isArray(raw.deps)
    ? raw.deps.map((d) => {
        const o = (d ?? {}) as Record<string, unknown>;
        return { table: String(o.table ?? ''), via: String(o.via ?? '') };
      })
    : [];
  const columns: SyncColumn[] = Array.isArray(raw.columns)
    ? raw.columns.map((c) => {
        const o = (c ?? {}) as Record<string, unknown>;
        const col: SyncColumn = {
          name: String(o.name ?? ''),
          type: String(o.type ?? ''),
          nullable: typeof o.nullable === 'boolean' ? o.nullable : true,
        };
        if (typeof o.typeOverride === 'string') col.typeOverride = o.typeOverride;
        return col;
      })
    : [];
  const diagnostics: SyncDiagnostic[] = Array.isArray(raw.diagnostics)
    ? raw.diagnostics.map((d) => {
        const o = (d ?? {}) as Record<string, unknown>;
        const diag: SyncDiagnostic = {
          level: String(o.level ?? ''),
          code: String(o.code ?? ''),
          message: String(o.message ?? ''),
        };
        if (typeof o.field === 'string') diag.field = o.field;
        return diag;
      })
    : [];
  const status: SyncStatus = {
    name: String(raw.name ?? ''),
    targetKind: String(raw.targetKind ?? ''),
    target: String(raw.target ?? ''),
    rootTable: String(raw.rootTable ?? ''),
    alias: String(raw.alias ?? ''),
    deps,
    columns,
    trackedRoots: Number(raw.trackedRoots ?? 0),
    trackedDocuments: Number(raw.trackedDocuments ?? 0),
    diagnostics,
    ok: Boolean(raw.ok),
  };
  if (typeof raw.catalog === 'string') status.catalog = raw.catalog;
  if (typeof raw.collection === 'string') status.collection = raw.collection;
  if (typeof raw.filter === 'string') status.filter = raw.filter;
  if (raw.lane && typeof raw.lane === 'object') {
    status.lane = parseOutboxLane(raw.lane as Record<string, unknown>);
  }
  if (raw.targetStatus && typeof raw.targetStatus === 'object') {
    const ts = raw.targetStatus as Record<string, unknown>;
    status.targetStatus = {
      exists: Boolean(ts.exists),
      health: String(ts.health ?? ''),
      documents: Number(ts.documents ?? 0),
      schemaVersion: Number(ts.schemaVersion ?? 0),
      reindexing: Boolean(ts.reindexing),
      unfitDocuments: Number(ts.unfitDocuments ?? 0),
    } satisfies SyncTargetStatus;
  }
  return status;
}

function parseSyncsStatus(raw: Record<string, unknown>): SyncsStatus {
  const arr = Array.isArray(raw.syncs) ? raw.syncs : [];
  return {
    database: String(raw.database ?? ''),
    lsn: Number(raw.lsn ?? 0),
    syncs: arr.map((s) => parseSyncStatus((s ?? {}) as Record<string, unknown>)),
  };
}

function extractAnswerError(answer: AdminAnswer): string {
  const raw = answer.text();
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (typeof parsed?.error === 'string' && parsed.error.length > 0) return parsed.error;
  } catch {
    // fallback to raw text
  }
  return raw || `HTTP ${answer.status}`;
}

interface LockCommonOptions {
  /** Milliseconds the lock lasts without a renewal; it is renewed every third of it. Default 15000. */
  leaseMs?: number;
  /** Milliseconds to wait for the lock; 0 (the default): only if it is free now. */
  waitMs?: number;
  /** Shown to people looking at the lock. */
  owner?: string;
  /** Called once if the lock is lost while held: its lease ran out before a renewal got through. */
  onLost?: () => void;
}

/**
 * How to take a lock. `read` is shared with other readers and takes no `maxWriters`; `write` (the
 * default) is alone, or with up to `maxWriters - 1` other writers (default 1). Every writer of a lock
 * names the same `maxWriters`; one that differs is refused with a `LockError`.
 */
export type { LockHolderInfo, LockInfo };

export type LockOptions = LockCommonOptions &
  (
    | { mode: 'read'; maxWriters?: never }
    | { mode?: 'write'; maxWriters?: number }
  );

export interface LockSessionOptions {
  leaseMs?: number;
  owner?: string;
  onLost?: () => void;
}

export type SessionLockOptions = {
  waitMs?: number;
  owner?: string;
  onLost?: () => void;
} & ({ mode: 'read'; maxWriters?: never } | { mode?: 'write'; maxWriters?: number });

export interface LockSession {
  readonly id: bigint;
  readonly lost: boolean;
  lock(name: string, opts?: SessionLockOptions): Promise<Lock | null>;
  close(): Promise<void>;
}

function lockAcquireOp(name: string, opts: LockOptions, session = 0n): LockOp {
  const common = {
    op: 'acquire' as const,
    name,
    leaseMs: Math.max(1, Math.round(opts.leaseMs ?? 15_000)),
    waitMs: Math.max(0, Math.round(opts.waitMs ?? 0)),
    owner: opts.owner ?? '',
    session,
  };
  if (opts.mode === 'read') {
    if (opts.maxWriters !== undefined) throw new TypeError('maxWriters is for write locks, not read locks');
    return { ...common, write: false };
  }
  const maxWriters = opts.maxWriters ?? 1;
  if (!Number.isInteger(maxWriters) || maxWriters < 1 || maxWriters > 10_000) {
    throw new RangeError('maxWriters is an integer from 1 to 10000');
  }
  return { ...common, write: true, maxWriters };
}

export interface Lock {
  readonly name: string;
  /** The fencing token: every grant of the name gets a higher one. */
  readonly token: bigint;
  readonly lost: boolean;
  release(): Promise<void>;
}



export interface DelayOptions {
  /** Milliseconds from now (default 0). */
  delayMs?: number;
  /** When to publish instead: a `Date`, RFC 3339 string, or ms since the epoch. */
  at?: TimestampInput;
  /** A delayed message waiting with this id is replaced; its id when it fires. */
  msgId?: string;
  headers?: Headers | Record<string, string>;
  reply?: string;
  sync?: boolean;
}

export interface DelayedResult {
  /** When it is due. */
  at: Date;
  /** It replaced a delayed message waiting with the same id. */
  replaced: boolean;
}

export type ScheduleMissed = 'skip' | 'latest' | 'all';

/** A schedule's settings: give `everyMs` or `cron`. */
export interface ScheduleSpec {
  subject: string;
  everyMs?: number;
  /** Cron expression (5 fields, or 6 with seconds first; `@daily`, …). */
  cron?: string;
  /** IANA time zone for `cron` (default UTC). */
  timezone?: string;
  /** Default `'skip'`: a late tick fires only within a tenth of the interval (at most 30 s). */
  missed?: ScheduleMissed;
  headers?: Headers | Record<string, string>;
  payload?: Uint8Array | string;
  /** Unset keeps what it was (a new schedule runs). */
  paused?: boolean;
}

export interface ScheduleInfo {
  name: string;
  subject: string;
  /** 0 for a cron schedule. */
  everyMs: number;
  cron: string;
  timezone: string;
  missed: ScheduleMissed;
  paused: boolean;
  /** When it fires next, or null. */
  nextAt: Date | null;
  fired: number;
  missedTicks: number;
  lastFiredAt: Date | null;
  lastError: string | null;
  createdAt: Date;
  createdBy: string;
}

export interface AppliedSchedule {
  applied: ResourceApplied;
  schedule: ScheduleInfo;
}

function serializeSchedule(spec: ScheduleSpec): Record<string, unknown> {
  const body: Record<string, unknown> = { subject: spec.subject };
  if (spec.everyMs !== undefined) body.everyMs = spec.everyMs;
  if (spec.cron !== undefined) body.cron = spec.cron;
  if (spec.timezone !== undefined) body.timezone = spec.timezone;
  if (spec.missed !== undefined) body.missed = spec.missed;
  if (spec.headers !== undefined) body.headers = Array.isArray(spec.headers) ? spec.headers : Object.entries(spec.headers);
  if (spec.payload !== undefined) {
    if (typeof spec.payload === 'string') body.payload = spec.payload;
    else body.payloadBase64 = Buffer.from(spec.payload).toString('base64');
  }
  if (spec.paused !== undefined) body.paused = spec.paused;
  return body;
}

export function parseScheduleInfo(raw: Record<string, unknown>): ScheduleInfo {
  const missed = raw.missed === 'latest' || raw.missed === 'all' ? raw.missed : 'skip';
  return {
    name: String(raw.name ?? ''),
    subject: String(raw.subject ?? ''),
    everyMs: Number(raw.everyMs ?? 0),
    cron: String(raw.cron ?? ''),
    timezone: String(raw.timezone ?? ''),
    missed,
    paused: Boolean(raw.paused),
    nextAt: parseOptTimestamp(raw.nextAt),
    fired: Number(raw.fired ?? 0),
    missedTicks: Number(raw.missedTicks ?? 0),
    lastFiredAt: parseOptTimestamp(raw.lastFiredAt),
    lastError: typeof raw.lastError === 'string' ? raw.lastError : null,
    createdAt: parseTimestamp(raw.createdAt),
    createdBy: String(raw.createdBy ?? ''),
  };
}


const utf8 = new TextEncoder();
const text = new TextDecoder();
const EMPTY_BYTES = new Uint8Array(0);
const EMPTY_HEADERS: Headers = [];

interface Session {
  socket: Socket;
  connected: Extract<Frame, { type: 'connected' }>;
  splitter: FrameSplitter;
  extra: Uint8Array[];
}

interface SqlPending {
  resolve: (a: SqlAnswer) => void;
  reject: (e: Error) => void;
  builder?: SqlAnswerBuilder;
}

interface StreamMeta {
  resultIndex: number;
  tag: string;
  rowsAffected: number;
  columns: SqlColumn[];
}

class SocketSqlStream implements SqlStream {
  readonly decoder = new SqlChunkDecoder();
  current: StreamMeta | null = null;
  private queue: SqlRowBatch[] = [];
  private head = 0;
  private waiter: { resolve: (r: IteratorResult<SqlRowBatch>) => void; reject: (e: Error) => void } | null = null;
  private finished = false;
  private err: Error | null = null;
  private _session: string | undefined;
  private _lsn: number | undefined;
  private readonly onCancel: (() => void) | null;

  constructor(onCancel: (() => void) | null) {
    this.onCancel = onCancel;
  }

  get session(): string | undefined {
    return this._session;
  }

  get lsn(): number | undefined {
    return this._lsn;
  }

  pushBatch(batch: SqlRowBatch): void {
    if (this.finished) return;
    if (this.waiter) {
      const w = this.waiter;
      this.waiter = null;
      w.resolve({ value: batch, done: false });
      return;
    }
    this.queue.push(batch);
  }

  finish(session?: string, lsn?: number): void {
    if (this.finished) return;
    this.finished = true;
    this._session = session;
    this._lsn = lsn;
    if (this.waiter) {
      const w = this.waiter;
      this.waiter = null;
      w.resolve({ value: undefined, done: true });
    }
  }

  fail(err: Error): void {
    if (this.finished) return;
    this.finished = true;
    this.err = err;
    if (this.waiter) {
      const w = this.waiter;
      this.waiter = null;
      w.reject(err);
    }
  }

  cancel(): void {
    if (this.finished) return;
    this.finished = true;
    this.queue.length = 0;
    this.head = 0;
    this.onCancel?.();
    if (this.waiter) {
      const w = this.waiter;
      this.waiter = null;
      w.resolve({ value: undefined, done: true });
    }
  }

  next(): Promise<IteratorResult<SqlRowBatch>> {
    if (this.head < this.queue.length) {
      const batch = this.queue[this.head++]!;
      if (this.head === this.queue.length) {
        this.queue.length = 0;
        this.head = 0;
      } else if (this.head > 64) {
        this.queue = this.queue.slice(this.head);
        this.head = 0;
      }
      return Promise.resolve({ value: batch, done: false });
    }
    if (this.err) {
      const e = this.err;
      this.err = null;
      return Promise.reject(e);
    }
    if (this.finished) return Promise.resolve({ value: undefined, done: true });
    return new Promise((resolve, reject) => {
      this.waiter = { resolve, reject };
    });
  }

  [Symbol.asyncIterator](): AsyncIterator<SqlRowBatch> {
    return {
      next: () => this.next(),
      return: () => {
        this.cancel();
        return Promise.resolve({ value: undefined, done: true });
      },
      throw: (e: unknown) => {
        this.cancel();
        return Promise.reject(e);
      },
    };
  }
}

function dispatchSqlResp(
  id: number,
  status: number,
  body: Uint8Array,
  sqls: Map<number, SqlPending>,
  sqlStreams: Map<number, SocketSqlStream>,
) {
  const w = sqls.get(id);
  if (w) {
    sqls.delete(id);
    try {
      const answer = decodeSqlAnswer(status, body);
      if (answer.ok) {
        const out: SqlAnswer = { results: answer.results };
        if (answer.session !== undefined) out.session = answer.session;
        if (answer.lsn !== undefined) out.lsn = answer.lsn;
        w.resolve(out);
      } else w.reject(new SqlError(answer.message, answer.code, answer.status, answer.session));
    } catch (e) {
      w.reject(e as Error);
    }
    return;
  }
  const s = sqlStreams.get(id);
  if (s) {
    sqlStreams.delete(id);
    try {
      const answer = decodeSqlAnswer(status, body);
      if (answer.ok) {
        for (let i = 0; i < answer.results.length; i++) {
          const r = answer.results[i]!;
          if (r.rows.length > 0) {
            s.pushBatch({
              resultIndex: i,
              columns: r.columns,
              rows: r.rows,
              tag: r.tag,
              rowsAffected: r.rowsAffected,
            });
          }
        }
        s.finish(answer.session, answer.lsn);
      } else {
        s.fail(new SqlError(answer.message, answer.code, answer.status, answer.session));
      }
    } catch (e) {
      s.fail(e as Error);
    }
  }
}

function dispatchSqlChunk(
  id: number,
  kind: number,
  body: Uint8Array,
  sqls: Map<number, SqlPending>,
  sqlStreams: Map<number, SocketSqlStream>,
) {
  const w = sqls.get(id);
  if (w) {
    let builder = w.builder;
    if (!builder) {
      builder = new SqlAnswerBuilder();
      w.builder = builder;
    }
    let answer;
    try {
      answer = builder.push(kind, body);
    } catch (e) {
      sqls.delete(id);
      w.reject(e as Error);
      return;
    }
    if (answer !== null) {
      sqls.delete(id);
      if (answer.ok) {
        const out: SqlAnswer = { results: answer.results };
        if (answer.session !== undefined) out.session = answer.session;
        if (answer.lsn !== undefined) out.lsn = answer.lsn;
        w.resolve(out);
      } else {
        w.reject(new SqlError(answer.message, answer.code, answer.status, answer.session));
      }
    }
    return;
  }
  const s = sqlStreams.get(id);
  if (s) {
    let ev;
    try {
      ev = s.decoder.decode(kind, body);
    } catch (e) {
      sqlStreams.delete(id);
      s.fail(e as Error);
      return;
    }
    if (ev === null) return;
    switch (ev.type) {
      case 'head':
        s.current = {
          resultIndex: ev.resultIndex,
          tag: ev.tag,
          rowsAffected: ev.rowsAffected,
          columns: ev.columns,
        };
        break;
      case 'rows': {
        const meta = s.current;
        if (!meta) {
          sqlStreams.delete(id);
          s.fail(new Error('SQL rows without result header'));
          return;
        }
        s.pushBatch({
          resultIndex: ev.resultIndex,
          columns: meta.columns,
          rows: ev.rows,
          tag: meta.tag,
          rowsAffected: meta.rowsAffected,
        });
        break;
      }
      case 'done':
        sqlStreams.delete(id);
        s.finish(ev.session, ev.lsn);
        break;
      case 'error':
        sqlStreams.delete(id);
        s.fail(new SqlError(ev.message, ev.code, ev.status, ev.session));
        break;
    }
  }
}

/** A pinned TCP connection to a specific cluster peer for 0-hop direct routing. */
class PeerConn {
  readonly node: string;
  readonly maxPayload: number;
  readonly protocolVersion: number;
  private socket: Socket;
  private closed = false;
  private nextId = 1;
  private searches = new Map<number, SearchPending>();
  private sqls = new Map<number, SqlPending>();
  private sqlStreams = new Map<number, SocketSqlStream>();
  private locks = new Map<number, { resolve: (r: LockReply) => void; reject: (e: Error) => void }>();
  private kvs = new Map<number, { resolve: (r: KvReply) => void; reject: (e: Error) => void }>();
  private queues = new Map<number, { resolve: (r: QueueReply) => void; reject: (e: Error) => void }>();

  constructor(session: Session, onRoutes: (epoch: bigint, routes: Route[]) => void, onClose: () => void) {
    this.node = session.connected.node;
    this.maxPayload = session.connected.maxPayload;
    this.protocolVersion = session.connected.version;
    this.socket = session.socket;
    const handle = (frame: Frame) => {
      switch (frame.type) {
        case 'search': {
          const w = this.searches.get(frame.id);
          this.searches.delete(frame.id);
          w?.resolve(frame.body);
          break;
        }
        case 'search_chunk':
          dispatchSearchChunk(frame.id, frame.flags, frame.body, this.searches);
          break;
        case 'sql':
          dispatchSqlResp(frame.id, frame.status, frame.body, this.sqls, this.sqlStreams);
          break;
        case 'sql_chunk':
          dispatchSqlChunk(frame.id, frame.kind, frame.body, this.sqls, this.sqlStreams);
          break;
        case 'lock': {
          const w = this.locks.get(frame.id);
          this.locks.delete(frame.id);
          w?.resolve(frame.reply);
          break;
        }
        case 'kv': {
          const w = this.kvs.get(frame.id);
          this.kvs.delete(frame.id);
          w?.resolve(frame.reply);
          break;
        }
        case 'queue': {
          const w = this.queues.get(frame.id);
          this.queues.delete(frame.id);
          w?.resolve(frame.reply);
          break;
        }
        case 'routes':
          onRoutes(frame.epoch, frame.routes);
          break;
        case 'ping':
          if (!this.closed) this.socket.write(PONG);
          break;
        case 'err':
          if (frame.code !== ERR_PERMISSION && frame.code !== ERR_SUBJECT) this.socket.destroy();
          break;
      }
    };
    for (const raw of session.extra) {
      try {
        handle(decode(raw));
      } catch {
        this.socket.destroy();
      }
    }
    this.socket.on('data', (chunk: Buffer) => {
      try {
        for (const raw of session.splitter.push(chunk)) handle(decode(raw));
      } catch {
        this.socket.destroy();
      }
    });
    this.socket.on('error', () => {});
    this.socket.on('close', () => {
      if (this.closed) return;
      this.closed = true;
      const err = new InFlightDisconnectError('peer disconnected');
      for (const w of this.searches.values()) w.reject(err);
      this.searches.clear();
      for (const w of this.sqls.values()) w.reject(err);
      this.sqls.clear();
      for (const s of this.sqlStreams.values()) s.fail(err);
      this.sqlStreams.clear();
      for (const w of this.locks.values()) w.reject(err);
      this.locks.clear();
      for (const w of this.kvs.values()) w.reject(err);
      this.kvs.clear();
      for (const w of this.queues.values()) w.reject(err);
      this.queues.clear();
      onClose();
    });
  }

  get isOpen(): boolean {
    return !this.closed;
  }

  searchOp(bytes: Uint8Array): Promise<Uint8Array> {
    if (this.closed) return Promise.reject(new ClosedError('peer disconnected'));
    const id = this.nextId++;
    const frame = encodeSearch(id, bytes);
    if (frame.length - 4 > this.maxPayload) {
      return Promise.reject(new RangeError(`request larger than ${this.maxPayload} bytes`));
    }
    return new Promise((resolve, reject) => {
      this.searches.set(id, { resolve, reject });
      this.socket.write(frame);
    });
  }

  sql(
    database: string,
    sql: string,
    params: readonly SqlParam[],
    session?: string,
    stale = false,
    minLsn?: number | bigint,
  ): Promise<SqlAnswer> {
    if (this.closed) return Promise.reject(new ClosedError('peer disconnected'));
    const id = this.nextId++;
    let frame: Uint8Array;
    try {
      frame = encodeSql(id, database, sql, params, session, stale, minLsn);
    } catch (e) {
      return Promise.reject(e);
    }
    if (frame.length - 4 > this.maxPayload) return Promise.reject(new RangeError(`request larger than ${this.maxPayload} bytes`));
    return new Promise((resolve, reject) => {
      this.sqls.set(id, { resolve, reject });
      this.socket.write(frame);
    });
  }

  sqlStream(
    database: string,
    sql: string,
    params: readonly SqlParam[],
    session?: string,
    stale = false,
    minLsn?: number | bigint,
  ): SocketSqlStream {
    if (this.closed) {
      const s = new SocketSqlStream(null);
      s.fail(new ClosedError('peer disconnected'));
      return s;
    }
    const id = this.nextId++;
    let frame: Uint8Array;
    try {
      frame = encodeSql(id, database, sql, params, session, stale, minLsn);
    } catch (e) {
      const s = new SocketSqlStream(null);
      s.fail(e as Error);
      return s;
    }
    if (frame.length - 4 > this.maxPayload) {
      const s = new SocketSqlStream(null);
      s.fail(new RangeError(`request larger than ${this.maxPayload} bytes`));
      return s;
    }
    const stream = new SocketSqlStream(() => {
      this.sqlStreams.delete(id);
      if (!this.closed) this.socket.write(encodeSqlCancel(id));
    });
    this.sqlStreams.set(id, stream);
    this.socket.write(frame);
    return stream;
  }

  lock(op: LockOp): Promise<LockReply> {
    if (this.closed) return Promise.reject(new ClosedError('peer disconnected'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.locks.set(id, { resolve, reject });
      this.socket.write(encodeLock(id, op));
    });
  }

  kv(name: string, op: KvOp): Promise<KvReply> {
    if (this.closed) return Promise.reject(new ClosedError('peer disconnected'));
    const id = this.nextId++;
    let frame: Uint8Array;
    try {
      frame = encodeKv(id, name, op);
    } catch (e) {
      return Promise.reject(e);
    }
    return new Promise((resolve, reject) => {
      this.kvs.set(id, { resolve, reject });
      this.socket.write(frame);
    });
  }

  queue(name: string, op: QueueOp): Promise<QueueReply> {
    if (this.closed) return Promise.reject(new ClosedError('peer disconnected'));
    const id = this.nextId++;
    let frame: Uint8Array;
    try {
      frame = encodeQueue(id, name, op);
    } catch (e) {
      return Promise.reject(e);
    }
    return new Promise((resolve, reject) => {
      this.queues.set(id, { resolve, reject });
      this.socket.write(frame);
    });
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.socket.destroy();
  }
}

/** Parse `host:port` or `[ipv6]:port`. */
export function parseAddr(addr: string): { host: string; port: number } {
  const trimmed = addr.trim();
  let host: string;
  let portStr: string;
  if (trimmed.startsWith('[')) {
    const close = trimmed.indexOf(']');
    if (close < 0 || trimmed[close + 1] !== ':') {
      throw new UnreachableError(`invalid address '${addr}'`);
    }
    host = trimmed.slice(1, close);
    portStr = trimmed.slice(close + 2);
  } else {
    const at = trimmed.lastIndexOf(':');
    if (at <= 0) throw new UnreachableError(`invalid address '${addr}'`);
    host = trimmed.slice(0, at);
    portStr = trimmed.slice(at + 1);
  }
  const port = Number(portStr);
  if (!host || !Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new UnreachableError(`invalid address '${addr}'`);
  }
  return { host, port };
}

class WrappedDeliveredMessage implements DeliveredMessage {
  readonly seq: bigint;
  readonly deliveries: number;
  readonly subject: string;
  readonly reply?: string;
  readonly headers: Headers;
  readonly payload: Uint8Array;
  private readonly raw: Delivered;
  private readonly sender: (subject: string, payload: Uint8Array | string, opts?: PublishOptions) => void;

  constructor(
    raw: Delivered,
    sender: (subject: string, payload: Uint8Array | string, opts?: PublishOptions) => void,
  ) {
    this.raw = raw;
    this.sender = sender;
    this.seq = raw.seq;
    this.deliveries = raw.deliveries;
    this.subject = raw.subject;
    if (raw.reply !== undefined) this.reply = raw.reply;
    this.headers = raw.headers;
    this.payload = raw.payload;
  }

  get time(): Date {
    return this.raw.time;
  }

  text(): string {
    return text.decode(this.payload);
  }

  header(name: string): string | undefined {
    const lower = name.toLowerCase();
    return this.headers.find(([n]) => n.toLowerCase() === lower)?.[1];
  }

  respond(answer: Uint8Array | string = EMPTY_BYTES, opts?: PublishOptions): boolean {
    if (!this.reply) return false;
    this.sender(this.reply, answer, opts);
    return true;
  }

  deadLetter(): DeadLetterMeta | null {
    return parseDeadLetterHeaders(this.headers);
  }

  static {
    const desc = Object.getOwnPropertyDescriptor(WrappedDeliveredMessage.prototype, 'time');
    if (desc) Object.defineProperty(WrappedDeliveredMessage.prototype, 'time', { ...desc, enumerable: true });
  }
}

/**
 * The addresses to try for a connection: a pinned connection's addresses (one
 * node's) in order; otherwise the known nodes and the seeds in random order,
 * each node's addresses kept together in the order it advertises them. The
 * address that worked last goes first.
 */
export function connectOrder(
  seeds: readonly string[],
  nodes: readonly NodeAddr[],
  pinned: boolean,
  lastGood: string | null,
): string[] {
  const groups: string[][] = [];
  if (pinned) {
    groups.push([...seeds]);
  } else {
    for (const n of nodes) groups.push(n.addrs);
    const listed = new Set(groups.flat());
    for (const s of seeds) if (!listed.has(s)) groups.push([s]);
    for (let i = groups.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [groups[i], groups[j]] = [groups[j]!, groups[i]!];
    }
  }
  const out = [...new Set(groups.flat())];
  if (lastGood !== null) {
    const i = out.indexOf(lastGood);
    if (i > 0) {
      out.splice(i, 1);
      out.unshift(lastGood);
    }
  }
  return out;
}

export class Client {
  private socket: Socket | null = null;
  private closed = false;
  private nextSid = 1;
  private subs = new Map<number, { pattern: string; handler: (msg: Message) => void }>();
  private flushes: Array<{ resolve: () => void; reject: (e: Error) => void }> = [];
  /** Frames to send once connected again. */
  private pending: Uint8Array[] = [];
  private known: NodeAddr[] = [];
  /** The address the primary connection was last made on: tried first. */
  private lastGood: string | null = null;
  /** Per node, the address its pinned connection was last made on. */
  private readonly peerGood = new Map<string, string>();
  private routes = new Map<string, { route: Route; rr: number }>();
  private peers = new Map<string, PeerConn>();
  private dialing = new Map<string, Promise<PeerConn | null>>();
  private lastError: string | null = null;
  /** This client's inbox prefix, subscribed to (`<inbox>.*`) on the first request. */
  private inbox: string | null = null;
  private nextReply = 1;
  /** Requests waiting for their reply, by the last token of their reply subject. */
  private replies = new Map<number, { resolve: (msg: Message) => void; reject: (e: Error) => void }>();
  private nextSearch = 1;
  private locks = new Map<number, { resolve: (r: LockReply) => void; reject: (e: Error) => void }>();
  private timers = new Map<number, { resolve: (r: TimerReply) => void; reject: (e: Error) => void }>();
  private kvs = new Map<number, { resolve: (r: KvReply) => void; reject: (e: Error) => void }>();
  private queues = new Map<number, { resolve: (r: QueueReply) => void; reject: (e: Error) => void }>();
  private searches = new Map<number, SearchPending>();
  private admins = new Map<number, { resolve: (a: AdminAnswer) => void; reject: (e: Error) => void }>();
  private sqls = new Map<number, SqlPending>();
  private sqlStreams = new Map<number, SocketSqlStream>();

  /** What the server said when this client last connected. */
  cluster = '';
  node = '';
  role: Role = 'read_only';
  maxPayload = 4 * 1024 * 1024;
  private protocolVersion = VERSION;

  private constructor(private opts: Options) {}

  /** Connect to the first seed that answers. Rejects if none does, or if the credentials are refused. */
  static async connect(opts: Options): Promise<Client> {
    if (!opts.seeds?.length) throw new Error('no seed nodes given');
    const split = splitPin(opts.seeds);
    const pin = opts.pin ?? split.pin;
    if (!pin) throw new Error(NO_PIN);
    if (!split.seeds.length) throw new Error('no seed nodes given');
    const client = new Client({ ...opts, seeds: split.seeds, pin });
    client.attach(await client.establish());
    return client;
  }

  /** The cluster's nodes, as last reported by the server. */
  get nodes(): NodeAddr[] {
    return [...this.known];
  }

  /** The current route table pushed by the server. */
  get currentRoutes(): Route[] {
    return [...this.routes.values()].map((e) => e.route);
  }

  /** Open a handle to KV store `name` in this connection's namespace. */
  kvStore(name: string): KvStore {
    return new KvStore(this, name);
  }

  /** @deprecated The older name of `kvStore`. */
  kv(name: string): KvStore {
    return this.kvStore(name);
  }

  /** @deprecated Use `kvStore(name).batch(writes)`; here every item names the same KV store. */
  kvBatch(items: KvBatchWrite[], opts?: { sync?: boolean }): Promise<bigint[]> {
    return this._kvBatch(items[0]?.kv ?? '', items, opts);
  }

  /** Internal: `KvStore.batch`, and `kvBatch`, whose items name their KV store. */
  async _kvBatch(
    store: string,
    items: readonly (KvWrite & { kv?: string })[],
    opts?: { sync?: boolean },
  ): Promise<bigint[]> {
    if (items.length === 0) throw new KvError('a batch has 1 to 1000 writes', 6);
    const wireItems: KvBatchItem[] = items.map((item) => {
      const key = typeof item.key === 'string' ? utf8.encode(item.key) : item.key;
      const value =
        item.value === undefined || item.value === null
          ? null
          : typeof item.value === 'string'
            ? utf8.encode(item.value)
            : item.value;
      const h = item.headers;
      const headers = !h ? EMPTY_HEADERS : Array.isArray(h) ? h : Object.entries(h);
      return { kv: item.kv ?? store, key, headers, value, expect: item.expect, ttl: wholeSecs('ttlSecs', item.ttlSecs) };
    });
    const reply = await this.kvRequest(store, { op: 'batch', items: wireItems, sync: opts?.sync }, false);
    if (reply.kind !== 'versions') throw new KvError('unexpected reply', 0);
    return reply.versions;
  }

  /** @deprecated Use `queue(name).consumer(…)`. */
  consumer(queue: string, name: string): Consumer {
    return this.queue(queue).consumer(name);
  }

  /**
   * Publish to `subject` and wait until every collecting queue has stored the
   * message. Pass `opts.sync: true` to force an immediate WAL `fdatasync` on
   * the leader and every in-sync replica of every durable collecting queue.
   */
  async publishStored(
    subject: string,
    payload: Uint8Array | string = EMPTY_BYTES,
    opts?: StoredPublishOptions,
  ): Promise<StoredPublishResult> {
    if (this.closed) throw new ClosedError('the client is closed');
    const bytes = typeof payload === 'string' ? utf8.encode(payload) : payload;
    if (bytes.length > this.maxPayload) throw new RangeError(`payload larger than ${this.maxPayload} bytes`);
    const h = opts?.headers;
    const headers = !h ? EMPTY_HEADERS : Array.isArray(h) ? h : Object.entries(h);
    const reply = await this.queueRequest(
      '',
      {
        op: 'publish',
        subject,
        reply: opts?.reply,
        msgId: opts?.msgId,
        headers,
        payload: bytes,
        sync: opts?.sync,
      },
      Boolean(opts?.msgId),
    );
    if (reply.kind !== 'stored') throw new QueueError('unexpected reply', 0);
    return { queues: reply.queues, reached: reply.reached };
  }

  /** Wrap a delivered queue message with convenience helpers. */
  wrapDelivered(m: Delivered): DeliveredMessage {
    return new WrappedDeliveredMessage(m, (subject, answer, opts) => this.publish(subject, answer, opts));
  }

  /** The last error the server reported, cleared by reading it. */
  takeError(): string | null {
    const e = this.lastError;
    this.lastError = null;
    return e;
  }

  // Server `Routes.epoch` is a per-node in-memory sequence that resets to 0 on
  // node restart, so always apply routes from the primary connection without
  // comparing epochs across nodes (matching Rust `ldp-client`).
  private applyRoutes(_epoch: bigint, routes: Route[]) {
    const prev = this.routes;
    const next = new Map<string, { route: Route; rr: number }>();
    for (const r of routes) {
      const key = `${r.component}:${r.name}`;
      next.set(key, { route: r, rr: prev.get(key)?.rr ?? 0 });
    }
    this.routes = next;
  }

  private routeTarget(component: number, name: string, preferReader: boolean): string | null {
    const entry = this.routes.get(`${component}:${name}`);
    if (!entry) return null;
    const r = entry.route;
    if (!preferReader) return r.leader || null;
    const pool = r.readers.length > 0 ? r.readers : r.leader ? [r.leader] : [];
    if (pool.length === 0) return null;
    const idx = (entry.rr++ >>> 0) % pool.length;
    return pool[idx] ?? null;
  }

  private async peerFor(nodeName: string | null): Promise<PeerConn | null> {
    if (!nodeName || nodeName === this.node || this.closed) return null;
    const existing = this.peers.get(nodeName);
    if (existing?.isOpen) return existing;
    const inflight = this.dialing.get(nodeName);
    if (inflight) return inflight;
    const node = this.known.find((n) => n.name === nodeName);
    if (!node || node.addrs.length === 0) return null;
    const p = (async () => {
      try {
        const session = await this.handshakeFirst(connectOrder(node.addrs, [], true, this.peerGood.get(nodeName) ?? null), (a) =>
          this.peerGood.set(nodeName, a),
        );
        if (this.closed) {
          session.socket.destroy();
          return null;
        }
        const conn = new PeerConn(
          session,
          (epoch, routes) => this.applyRoutes(epoch, routes),
          () => {
            if (this.peers.get(nodeName) === conn) this.peers.delete(nodeName);
          },
        );
        this.peers.set(nodeName, conn);
        return conn;
      } catch {
        return null;
      } finally {
        this.dialing.delete(nodeName);
      }
    })();
    this.dialing.set(nodeName, p);
    return p;
  }

  /** Publish a message. Queued while reconnecting; `flush()` waits until the server has it. */
  publish(subject: string, payload: Uint8Array | string = EMPTY_BYTES, opts?: PublishOptions): void {
    if (this.closed) throw new ClosedError('the client is closed');
    const bytes = typeof payload === 'string' ? utf8.encode(payload) : payload;
    if (bytes.length > this.maxPayload) throw new RangeError(`payload larger than ${this.maxPayload} bytes`);
    const h = opts?.headers;
    const headers = !h ? EMPTY_HEADERS : Array.isArray(h) ? h : Object.entries(h);
    this.send(encodePub(subject, bytes, headers, opts?.reply ?? ''));
  }

  /**
   * Publish a request and resolve with the first reply; rejects with a
   * `TimeoutError` if none comes in time. Subscribers and queue consumers alike can answer.
   */
  request(subject: string, payload: Uint8Array | string = EMPTY_BYTES, opts?: RequestOptions): Promise<Message> {
    if (this.closed) return Promise.reject(new ClosedError('the client is closed'));
    if (!this.inbox) {
      const inbox = newInbox();
      this.inbox = inbox;
      this.subscribe(`${inbox}.*`, (msg) => {
        const token = Number(msg.subject.slice(inbox.length + 1));
        this.replies.get(token)?.resolve(msg);
      });
    }
    const token = this.nextReply++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.replies.delete(token);
        reject(new TimeoutError('no reply in time'));
      }, opts?.timeoutMs ?? 5000);
      const done = () => {
        clearTimeout(timer);
        this.replies.delete(token);
      };
      this.replies.set(token, {
        resolve: (msg) => {
          done();
          if (msg.payload.byteLength === 0 && msg.header(STATUS_HEADER) === STATUS_NO_RESPONDERS) {
            reject(new NoRespondersError('no responders: nobody receives this subject'));
            return;
          }
          resolve(msg);
        },
        reject: (e) => (done(), reject(e)),
      });
      try {
        this.publish(subject, payload, { headers: opts?.headers, reply: `${this.inbox}.${token}` });
      } catch (e) {
        done();
        reject(e);
      }
    });
  }

  async requestStored(
    subject: string,
    payload: Uint8Array | string = EMPTY_BYTES,
    opts?: RequestOptions & { msgId?: string; sync?: boolean },
  ): Promise<Message> {
    if (this.closed) throw new ClosedError('the client is closed');
    if (!this.inbox) {
      const inbox = newInbox();
      this.inbox = inbox;
      this.subscribe(`${inbox}.*`, (msg) => {
        const token = Number(msg.subject.slice(inbox.length + 1));
        this.replies.get(token)?.resolve(msg);
      });
    }
    const token = this.nextReply++;
    let done = () => {};
    const replyPromise = new Promise<Message>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.replies.delete(token);
        reject(new TimeoutError('no reply in time'));
      }, opts?.timeoutMs ?? 5000);
      done = () => {
        clearTimeout(timer);
        this.replies.delete(token);
      };
      this.replies.set(token, {
        resolve: (msg) => {
          done();
          if (msg.payload.byteLength === 0 && msg.header(STATUS_HEADER) === STATUS_NO_RESPONDERS) {
            reject(new NoRespondersError('no responders: nobody receives this subject'));
            return;
          }
          resolve(msg);
        },
        reject: (e) => (done(), reject(e)),
      });
    });
    replyPromise.catch(() => {});
    let res: { queues: number; reached: number };
    try {
      res = await this.publishStored(subject, payload, {
        headers: opts?.headers,
        reply: `${this.inbox}.${token}`,
        msgId: opts?.msgId,
        sync: opts?.sync,
      });
    } catch (e) {
      done();
      throw e;
    }
    if (res.queues === 0 && res.reached === 0) {
      done();
      throw new NoRespondersError('no responders: nobody receives this subject');
    }
    return replyPromise;
  }

  private async sendSearchOp(
    catalog: string,
    opBytes: Uint8Array,
    isRead: boolean,
    repeatable: boolean,
    retryMs = 8_000,
  ): Promise<sw.DecodedSearchReply> {
    if (this.closed) throw new ClosedError('the client is closed');
    const deadline = nowMs() + retryMs;
    let wait = 50;
    for (;;) {
      if (this.closed) throw new ClosedError('the client is closed');
      let retryErr: Error | null = null;
      try {
        const target = catalog ? this.routeTarget(ROUTE_SEARCH, catalog, isRead) : null;
        const peer = target ? await this.peerFor(target) : null;
        let replyBytes: Uint8Array;
        if (peer) {
          try {
            replyBytes = await peer.searchOp(opBytes);
          } catch (e) {
            if (e instanceof InFlightDisconnectError && !repeatable) throw new UnknownError('disconnected');
            if (!(e instanceof ClosedError) || this.closed) throw e;
            replyBytes = await this.sendPrimarySearchOp(opBytes);
          }
        } else {
          replyBytes = await this.sendPrimarySearchOp(opBytes);
        }
        const reply = sw.decodeSearchReply(replyBytes);
        if (reply.kind === 'error') {
          const err = new sw.SearchError(reply.error.code, reply.error.message, true);
          if (reply.error.code !== sw.SEARCH_UNAVAILABLE) throw err;
          retryErr = err;
        } else {
          return reply;
        }
      } catch (e) {
        if (e instanceof InFlightDisconnectError && !repeatable) throw new UnknownError('disconnected');
        if (e instanceof ClosedError && !this.closed && repeatable) {
          retryErr = e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
        } else {
          throw e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
        }
      }
      if (this.closed || nowMs() + wait > deadline) {
        throw retryErr ?? new ClosedError('disconnected');
      }
      await new Promise((r) => setTimeout(r, wait));
      wait = Math.min(wait * 2, 500);
    }
  }

  private sendPrimarySearchOp(opBytes: Uint8Array): Promise<Uint8Array> {
    const id = this.nextSearch++;
    const frame = encodeSearch(id, opBytes);
    if (frame.length - 4 > this.maxPayload) {
      return Promise.reject(new RangeError(`request larger than ${this.maxPayload} bytes`));
    }
    return new Promise((resolve, reject) => {
      this.searches.set(id, { resolve, reject });
      try {
        this.send(frame);
      } catch (e) {
        this.searches.delete(id);
        reject(e);
      }
    });
  }

  catalog(name: string): sw.Catalog {
    return new CatalogHandle(this, name);
  }

  /** @internal */
  async _listCollections(catalog: string): Promise<sw.CollectionInfo[]> {
    const reply = await this.sendSearchOp(catalog, sw.encodeListCollections(catalog), true, true);
    if (reply.kind !== 'collections') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.collections;
  }

  /** @internal */
  async _getCollection(catalog: string, name: string): Promise<sw.CollectionInfo | null> {
    try {
      const reply = await this.sendSearchOp(catalog, sw.encodeGetCollection(catalog, name), true, true);
      if (reply.kind !== 'collection') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
      return reply.collection;
    } catch (e) {
      if (e instanceof sw.SearchError && e.notFound) return null;
      throw e;
    }
  }

  /** @internal */
  async _ensureCollection(catalog: string, name: string, spec: sw.CollectionSpec): Promise<sw.AppliedCollection> {
    const reply = await this.sendSearchOp(catalog, sw.encodeEnsureCollection(catalog, name, spec), false, true, 10_000);
    if (reply.kind !== 'ensured') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.applied;
  }

  /** @internal */
  async _diffSchema(catalog: string, name: string, spec: sw.CollectionSpec): Promise<sw.SchemaDiff> {
    const reply = await this.sendSearchOp(catalog, sw.encodeDiffSchema(catalog, name, spec), true, true);
    if (reply.kind !== 'schemaDiff') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.diff;
  }

  /** @internal */
  async _deleteCollection(catalog: string, name: string): Promise<boolean> {
    const reply = await this.sendSearchOp(catalog, sw.encodeDeleteCollection(catalog, name), false, true);
    if (reply.kind !== 'deleted') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.deleted;
  }

  async multiSearch(
    searches: readonly sw.MultiSearchItem[],
  ): Promise<({ ok: true; result: sw.SearchResult } | { ok: false; error: sw.SearchError })[]> {
    const first = searches[0];
    const singleCatalog =
      first && !first.namespace && searches.every((s) => !s.namespace && s.catalog === first.catalog)
        ? first.catalog
        : '';
    const reply = await this.sendSearchOp(singleCatalog, sw.encodeMultiSearch(searches), true, true);
    if (reply.kind !== 'multi_search_result') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.results.map((item) =>
      item.ok
        ? { ok: true as const, result: item.result }
        : { ok: false as const, error: new sw.SearchError(item.error.code, item.error.message, true) },
    );
  }

  /** @internal */
  async _createSnapshot(catalog: string): Promise<{ id: string; idleTimeoutMs: number }> {
    const reply = await this.sendSearchOp(catalog, sw.encodeCreateSnapshot(catalog), true, true);
    if (reply.kind !== 'snapshot') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply;
  }

  /** @internal */
  async _closeSnapshot(catalog: string, id: string): Promise<boolean> {
    const reply = await this.sendSearchOp(catalog, sw.encodeCloseSnapshot(catalog, id), true, true);
    if (reply.kind !== 'deleted') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.deleted;
  }

  /** @internal */
  async _searchCollection<T = Record<string, unknown>>(
    catalog: string,
    collection: string,
    query: sw.SearchQuery = {},
  ): Promise<sw.SearchResult<T>> {
    const reply = await this.sendSearchOp(catalog, sw.encodeSearch(catalog, collection, query), true, true);
    if (reply.kind !== 'search_result') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.result as sw.SearchResult<T>;
  }

  /** @internal */
  async _getDoc<T = Record<string, unknown>>(catalog: string, collection: string, id: string): Promise<T | null> {
    const reply = await this.sendSearchOp(catalog, sw.encodeGetDoc(catalog, collection, id), true, true);
    if (reply.kind !== 'doc') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    if (!reply.found) return null;
    return JSON.parse(text.decode(reply.raw)) as T;
  }

  /** @internal */
  async _upsertDoc<T = Record<string, unknown>>(
    catalog: string,
    collection: string,
    doc: Uint8Array | string | object,
  ): Promise<T> {
    const reply = await this.sendSearchOp(catalog, sw.encodeUpsertDoc(catalog, collection, doc), false, false);
    if (reply.kind !== 'doc') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    return JSON.parse(text.decode(reply.raw)) as T;
  }

  /** @internal */
  async _patchDoc<T = Record<string, unknown>>(
    catalog: string,
    collection: string,
    id: string,
    patch: Uint8Array | string | object,
  ): Promise<T> {
    const reply = await this.sendSearchOp(catalog, sw.encodePatchDoc(catalog, collection, id, patch), false, false);
    if (reply.kind !== 'doc') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    return JSON.parse(text.decode(reply.raw)) as T;
  }

  /** @internal */
  async _deleteDoc(catalog: string, collection: string, id: string): Promise<boolean> {
    const reply = await this.sendSearchOp(catalog, sw.encodeDeleteDoc(catalog, collection, id), false, true);
    if (reply.kind !== 'deleted') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.deleted;
  }

  /** @internal */
  async _deleteWhere(catalog: string, collection: string, opts: sw.DeleteWhereOptions): Promise<number> {
    const reply = await this.sendSearchOp(catalog, sw.encodeDeleteWhere(catalog, collection, opts), false, false);
    if (reply.kind !== 'deleted_count') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.numDeleted;
  }

  /** @internal */
  async _importDocs(
    catalog: string,
    collection: string,
    docs: readonly (Uint8Array | string | object)[],
  ): Promise<sw.ImportItemResult[]> {
    if (docs.length === 0) return [];
    const budget = Math.max(64 * 1024, this.maxPayload - 4096);
    const serialized = docs.map((d) =>
      d instanceof Uint8Array ? d : utf8.encode(typeof d === 'string' ? d : JSON.stringify(d)),
    );
    const all: sw.ImportItemResult[] = [];
    let start = 0;
    while (start < serialized.length) {
      let bytes = 64 + utf8.encode(catalog).length + utf8.encode(collection).length;
      let end = start;
      while (end < serialized.length) {
        const next = serialized[end]!.byteLength + 8;
        if (end > start && bytes + next > budget) break;
        bytes += next;
        end++;
      }
      const reply = await this.sendSearchOp(
        catalog,
        sw.encodeImportDocs(catalog, collection, serialized.slice(start, end)),
        false,
        false,
      );
      if (reply.kind !== 'import_result') throw new sw.SearchError(500, `unexpected search reply: ${reply.kind}`);
      for (const item of reply.results) all.push(item);
      start = end;
    }
    return all;
  }

  /**
   * Raw namespace resource management call (`ADMIN_REQ` / `ADMIN_RESP`) against
   * `/kv-stores`, `/queues`, or `/databases` under this connection's namespace.
   */
  async adminRequest(method: string, path: string, body?: unknown, timeoutMs?: number): Promise<AdminAnswer> {
    const upper = method.toUpperCase();
    const repeatable =
      upper === 'GET' ||
      upper === 'HEAD' ||
      upper === 'PUT' ||
      upper === 'DELETE' ||
      (upper === 'POST' && (path.endsWith('/describe') || path.endsWith('/wait')));
    const bytes = body === undefined ? EMPTY_BYTES : utf8.encode(typeof body === 'string' ? body : JSON.stringify(body));
    const retryMs = timeoutMs !== undefined ? Math.max(10_000, timeoutMs) : 10_000;
    const deadline = nowMs() + retryMs;
    let wait = 50;
    for (;;) {
      if (this.closed) throw new ClosedError('the client is closed');
      let failure: Error;
      try {
        const id = this.nextSearch++;
        const answer = await new Promise<AdminAnswer>((resolve, reject) => {
          this.admins.set(id, { resolve, reject });
          try {
            this.send(encodeAdmin(id, upper, path, bytes));
          } catch (e) {
            this.admins.delete(id);
            reject(e);
          }
        });
        if (answer.status !== 503) return answer;
        failure = new ResourceError(answer.status, extractAnswerError(answer));
      } catch (e) {
        if (e instanceof InFlightDisconnectError && !repeatable) throw new UnknownError('disconnected');
        if (this.closed || !(e instanceof ClosedError)) throw e;
        failure = e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
      }
      if (nowMs() + wait > deadline) throw failure;
      await new Promise((r) => setTimeout(r, wait));
      wait = Math.min(wait * 2, 500);
    }
  }

  /**
   * The namespace admin handle: `provision(manifest)` creates or updates
   * databases, catalogs, KV stores and queues, and `delete*` removes them
   * (needs a namespace `admin` token).
   */
  admin(): NamespaceAdmin {
    return new NamespaceAdmin(this);
  }

  /** Open a handle to SQL database `name` in this namespace. */
  db(name: string): DatabaseHandle {
    return new DatabaseHandle(this, name);
  }

  /** @deprecated Use `db(name).outboxStatus()`. */
  outboxStatus(database: string): Promise<OutboxStatus> {
    return this.db(database).outboxStatus();
  }

  /** @deprecated Use `db(name).syncsStatus()`. */
  syncStatus(database: string): Promise<SyncsStatus> {
    return this.db(database).syncsStatus();
  }

  /** @deprecated Use `db(name).syncsStatus()`. */
  syncsStatus(database: string): Promise<SyncsStatus> {
    return this.db(database).syncsStatus();
  }

  /** @deprecated Use `db(name).waitOutbox(…)`. */
  waitOutbox(database: string, opts?: WaitOutboxOptions): Promise<WaitOutboxResult> {
    return this.db(database).waitOutbox(opts);
  }

  /** @deprecated Use `db(name).waitSync(…)`. */
  waitSync(database: string, sync: string, opts?: WaitSyncOptions): Promise<WaitOutboxResult> {
    return this.db(database).waitSync(sync, opts);
  }

  /** @deprecated Use `db(name).sql(…)`. */
  sql(database: string, query: string | Bound, values?: readonly SqlParam[], opts?: SqlOptions): Promise<SqlAnswer> {
    return this.db(database).sql(query, values, opts);
  }

  /** @deprecated Use `db(name).sqlStream(…)`. */
  sqlStream(database: string, query: string | Bound, values?: readonly SqlParam[], opts?: SqlOptions): SqlStream {
    return this.db(database).sqlStream(query, values, opts);
  }

  /** @deprecated Use `db(name).sqlStreamStale(…)`. */
  sqlStreamStale(
    database: string,
    query: string | Bound,
    values?: readonly SqlParam[],
    opts?: { minLsn?: number | bigint },
  ): SqlStream {
    return this.db(database).sqlStreamStale(query, values, opts);
  }

  /** The namespace this client serves. */
  get namespace(): string {
    return this.opts.namespace;
  }

  /** Declaratively ensure a KV store exists in this namespace (requires namespace `admin` role). */
  async _ensureKv(name: string, opts?: EnsureKvStoreOptions): Promise<AppliedKvStore> {
    const payload: Record<string, unknown> = {};
    if (opts?.tier !== undefined) payload.tier = opts.tier;
    if (opts?.tolerance !== undefined) payload.tolerance = opts.tolerance;
    if (opts?.readReplicas !== undefined) payload.readReplicas = opts.readReplicas;
    if (opts?.ttlSecs !== undefined) payload.ttlSecs = wholeSecs('ttlSecs', opts.ttlSecs);
    if (opts?.maxBytes !== undefined) payload.maxBytes = opts.maxBytes;
    if (opts?.whenFull !== undefined) payload.whenFull = opts.whenFull;
    if (opts?.publishTo !== undefined) payload.publishTo = opts.publishTo;
    const answer = await this.adminRequest('PUT', `/kv-stores/${pathSegment(name)}`, payload);
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as Record<string, unknown>;
    const kvStore = parseKvInfo((data.kvStore ?? {}) as Record<string, unknown>);
    return { applied: parseApplied(data.applied), kvStore, kv: kvStore };
  }

  /** List KV stores in this namespace. */
  async listKvStores(): Promise<KvStoreInfo[]> {
    const answer = await this.adminRequest('GET', '/kv-stores');
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as { kvStores?: Record<string, unknown>[] };
    return (data.kvStores ?? []).map(parseKvInfo);
  }

  /** @deprecated The older name of `listKvStores`. */
  listKvs(): Promise<KvStoreInfo[]> {
    return this.listKvStores();
  }

  /** Delete a KV store from this namespace (`true` if deleted, `false` if absent). */
  async _deleteKv(name: string): Promise<boolean> {
    const answer = await this.adminRequest('DELETE', `/kv-stores/${pathSegment(name)}`);
    if (answer.ok) return true;
    if (answer.status === 404) return false;
    throw new ResourceError(answer.status, extractAnswerError(answer));
  }

  /** Open a queue handle for inspection, purge, DLQ requeue, and live controls. */
  queue(name: string): QueueHandle {
    assertQueueSeg('queue', name);
    return new QueueHandle(this, name);
  }

  /** Declaratively ensure a queue exists in this namespace (requires namespace `admin` role). */
  async _ensureQueue(name: string, opts: EnsureQueueOptions): Promise<AppliedQueue> {
    const payload: Record<string, unknown> = { subjects: [...opts.subjects] };
    if (opts.tier !== undefined) payload.tier = opts.tier;
    if (opts.tolerance !== undefined) payload.tolerance = opts.tolerance;
    if (opts.maxBytes !== undefined) payload.maxBytes = opts.maxBytes;
    if (opts.maxAgeSecs !== undefined) payload.maxAgeSecs = wholeSecs('maxAgeSecs', opts.maxAgeSecs);
    if (opts.ackWaitSecs !== undefined) payload.ackWaitSecs = wholeSecs('ackWaitSecs', opts.ackWaitSecs);
    if (opts.latestPerSubject !== undefined) payload.latestPerSubject = opts.latestPerSubject;
    if (opts.maxDeliveries !== undefined) payload.maxDeliveries = opts.maxDeliveries;
    if (opts.deadLetterSubject !== undefined) payload.deadLetterSubject = opts.deadLetterSubject;
    if (opts.paused !== undefined) payload.paused = opts.paused;
    if (opts.rateLimit !== undefined) {
      payload.rateLimit = opts.rateLimit === null ? null : serializeRateLimit(opts.rateLimit);
    }
    if (opts.maxInFlight !== undefined) payload.maxInFlight = Math.max(0, Math.trunc(opts.maxInFlight));
    const answer = await this.adminRequest('PUT', `/queues/${pathSegment(name)}`, payload);
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as Record<string, unknown>;
    return { applied: parseApplied(data.applied), queue: parseQueueInfo((data.queue ?? {}) as Record<string, unknown>) };
  }

  /** Fetch live metadata and consumer metrics for a single queue (`null` if absent). */
  async getQueue(name: string): Promise<QueueInfo | null> {
    assertQueueSeg('queue', name);
    const answer = await this.adminRequest('GET', `/queues/${pathSegment(name)}`);
    if (answer.status === 404) return null;
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as Record<string, unknown>;
    return parseQueueInfo((data.queue ?? data) as Record<string, unknown>);
  }

  /** List queues in this namespace (excluding internal key-value change feeds). */
  async listQueues(): Promise<QueueInfo[]> {
    const answer = await this.adminRequest('GET', '/queues');
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as { queues?: Record<string, unknown>[] };
    return (data.queues ?? []).map(parseQueueInfo);
  }

  /** Delete a queue from this namespace (`true` if deleted, `false` if absent). */
  async _deleteQueue(name: string): Promise<boolean> {
    const answer = await this.adminRequest('DELETE', `/queues/${pathSegment(name)}`);
    if (answer.ok) return true;
    if (answer.status === 404) return false;
    throw new ResourceError(answer.status, extractAnswerError(answer));
  }

  /** @internal */
  async _queuePeek(queue: string, opts?: PeekOptions): Promise<PeekResult> {
    assertQueueSeg('queue', queue);
    const reply = await this.queueRequest(queue, {
      op: 'peek',
      after: opts?.after !== undefined ? toBigIntSeq(opts.after) : 0n,
      before: opts?.before !== undefined ? toBigIntSeq(opts.before) : 0n,
      limit: Math.max(1, Math.min(200, Math.trunc(opts?.limit ?? 25))),
      subjectFilter: opts?.subject ?? '',
      newestFirst: opts?.newestFirst ?? true,
      includePayload: opts?.includePayload ?? true,
    });
    if (reply.kind !== 'peeked') throw new QueueError('unexpected reply', 0);
    return {
      first: reply.first,
      last: reply.last,
      total: reply.total,
      bytes: reply.bytes,
      more: reply.more,
      messages: reply.messages.map(wrapPeekedMessage),
    };
  }

  /** @internal */
  async _queueGet(queue: string, seq: bigint): Promise<PeekedQueueMessage | null> {
    assertQueueSeg('queue', queue);
    const reply = await this.queueRequest(queue, { op: 'get', seq });
    if (reply.kind !== 'message') throw new QueueError('unexpected reply', 0);
    return reply.message ? wrapPeekedMessage(reply.message) : null;
  }

  /** @internal */
  async _queueDelete(queue: string, seqs: readonly bigint[]): Promise<DeleteResult> {
    assertQueueSeg('queue', queue);
    if (seqs.length === 0) return { deleted: 0n, freedBytes: 0n };
    const reply = await this.queueRequest(queue, { op: 'delete', seqs: [...seqs] });
    if (reply.kind !== 'deleted') throw new QueueError('unexpected reply', 0);
    return { deleted: reply.deleted, freedBytes: reply.freedBytes };
  }

  /** @internal */
  async _queuePurge(queue: string, opts?: PurgeOptions): Promise<PurgeResult> {
    assertQueueSeg('queue', queue);
    const reply = await this.queueRequest(
      queue,
      {
        op: 'purge',
        beforeSeq: opts?.beforeSeq !== undefined ? toBigIntSeq(opts.beforeSeq) : 0n,
        subjectFilter: opts?.subject ?? '',
        limit: Math.max(0, Math.trunc(opts?.limit ?? 0)),
      },
      false,
    );
    if (reply.kind !== 'purged') throw new QueueError('unexpected reply', 0);
    return { deleted: reply.deleted, freedBytes: reply.freedBytes, more: reply.more };
  }

  /** @internal */
  async _queueRequeue(queue: string, seqs: readonly bigint[], all: boolean, opts?: RequeueOptions): Promise<RequeueResult> {
    assertQueueSeg('queue', queue);
    if (!all && seqs.length === 0) {
      return { requeued: 0n, deleted: 0n, skipped: 0n, more: false, errors: [] };
    }
    const reply = await this.queueRequest(
      queue,
      {
        op: 'requeue',
        seqs: [...seqs],
        all,
        limit: Math.max(0, Math.trunc(opts?.limit ?? 0)),
        subjectFilter: opts?.subject ?? '',
        targetQueue: opts?.targetQueue ?? '',
        targetSubject: opts?.targetSubject ?? '',
        keep: Boolean(opts?.keep),
      },
      false,
    );
    if (reply.kind !== 'requeued') throw new QueueError('unexpected reply', 0);
    return {
      requeued: reply.requeued,
      deleted: reply.deleted,
      skipped: reply.skipped,
      more: reply.more,
      errors: reply.errors,
    };
  }

  /** @internal */
  async _setQueueControls(queue: string, controls: QueueControls): Promise<QueueInfo> {
    assertQueueSeg('queue', queue);
    const answer = await this.adminRequest('PATCH', `/queues/${pathSegment(queue)}/controls`, serializeQueueControls(controls));
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as Record<string, unknown>;
    return parseQueueInfo((data.queue ?? data) as Record<string, unknown>);
  }

  /** @internal */
  async _queuePauseAction(queue: string, action: 'pause' | 'resume'): Promise<QueueInfo> {
    assertQueueSeg('queue', queue);
    const answer = await this.adminRequest('POST', `/queues/${pathSegment(queue)}/${action}`);
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as Record<string, unknown>;
    return parseQueueInfo((data.queue ?? data) as Record<string, unknown>);
  }

  /** @internal */
  async _setConsumerControls(queue: string, consumer: string, controls: QueueControls): Promise<ConsumerInfo | null> {
    assertQueueSeg('queue', queue);
    assertQueueSeg('consumer', consumer);
    const answer = await this.adminRequest(
      'PATCH',
      `/queues/${pathSegment(queue)}/consumers/${pathSegment(consumer)}/controls`,
      serializeQueueControls(controls),
    );
    if (!answer.ok) {
      const msg = extractAnswerError(answer);
      if (answer.status === 404 && msg.includes('has no consumer')) return null;
      throw new ResourceError(answer.status, msg);
    }
    return parseConsumerControlsReply(answer.json() as Record<string, unknown>);
  }

  /** @internal */
  async _consumerPauseAction(queue: string, consumer: string, action: 'pause' | 'resume'): Promise<ConsumerInfo | null> {
    assertQueueSeg('queue', queue);
    assertQueueSeg('consumer', consumer);
    const answer = await this.adminRequest(
      'POST',
      `/queues/${pathSegment(queue)}/consumers/${pathSegment(consumer)}/${action}`,
    );
    if (!answer.ok) {
      const msg = extractAnswerError(answer);
      if (answer.status === 404 && msg.includes('has no consumer')) return null;
      throw new ResourceError(answer.status, msg);
    }
    return parseConsumerControlsReply(answer.json() as Record<string, unknown>);
  }

  /** @internal */
  async _deleteConsumer(queue: string, consumer: string): Promise<boolean> {
    assertQueueSeg('queue', queue);
    assertQueueSeg('consumer', consumer);
    const answer = await this.adminRequest(
      'DELETE',
      `/queues/${pathSegment(queue)}/consumers/${pathSegment(consumer)}`,
    );
    if (answer.status === 404) return false;
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as { deleted?: boolean };
    return Boolean(data.deleted ?? true);
  }

  /** Declaratively ensure a SQL database exists in this namespace (requires namespace `admin` role). */
  async _ensureDatabase(name: string, opts?: EnsureDatabaseOptions): Promise<AppliedDatabase> {
    const payload: Record<string, unknown> = {};
    if (opts?.tolerance !== undefined) payload.tolerance = opts.tolerance;
    if (opts?.readReplicas !== undefined) payload.readReplicas = opts.readReplicas;
    if (opts?.backup !== undefined) payload.backup = opts.backup;
    const answer = await this.adminRequest('PUT', `/databases/${pathSegment(name)}`, payload);
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as Record<string, unknown>;
    return {
      applied: parseApplied(data.applied),
      database: parseDatabaseInfo((data.database ?? {}) as Record<string, unknown>),
    };
  }

  /** List SQL databases in this namespace. */
  async listDatabases(): Promise<DatabaseInfo[]> {
    const answer = await this.adminRequest('GET', '/databases');
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as { databases?: Record<string, unknown>[] };
    return (data.databases ?? []).map(parseDatabaseInfo);
  }

  /** Delete a SQL database from this namespace (`true` if deleted, `false` if absent). */
  async _deleteDatabase(name: string): Promise<boolean> {
    const answer = await this.adminRequest('DELETE', `/databases/${pathSegment(name)}`);
    if (answer.ok) return true;
    if (answer.status === 404) return false;
    throw new ResourceError(answer.status, extractAnswerError(answer));
  }

  /** Declaratively ensure a search catalog exists in this namespace (requires namespace `admin` role). */
  async _ensureCatalog(name: string, opts?: EnsureCatalogOptions): Promise<AppliedCatalog> {
    const payload: Record<string, unknown> = {};
    if (opts?.tolerance !== undefined) payload.tolerance = opts.tolerance;
    if (opts?.readReplicas !== undefined) payload.readReplicas = opts.readReplicas;
    const answer = await this.adminRequest('PUT', `/catalogs/${pathSegment(name)}`, payload);
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as Record<string, unknown>;
    return {
      applied: parseApplied(data.applied),
      catalog: parseCatalogInfo((data.catalog ?? {}) as Record<string, unknown>),
    };
  }

  /** List search catalogs in this namespace. */
  async listCatalogs(): Promise<CatalogInfo[]> {
    const answer = await this.adminRequest('GET', '/catalogs');
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as { catalogs?: Record<string, unknown>[] };
    return (data.catalogs ?? []).map(parseCatalogInfo);
  }

  /** Delete a search catalog from this namespace (`true` if deleted, `false` if absent). */
  async _deleteCatalog(name: string): Promise<boolean> {
    const answer = await this.adminRequest('DELETE', `/catalogs/${pathSegment(name)}`);
    if (answer.ok) return true;
    if (answer.status === 404) return false;
    throw new ResourceError(answer.status, extractAnswerError(answer));
  }

  /** @internal Behind `DatabaseHandle.sql`. */
  async _sql(database: string, query: string | Bound, values?: readonly SqlParam[], opts?: SqlOptions): Promise<SqlAnswer> {
    const [sql, params] = resolveSql(query, values);
    const deadline = nowMs() + 8_000;
    let wait = 50;
    for (;;) {
      try {
        return await this.sqlOnce(database, sql, params, opts);
      } catch (e) {
        if (e instanceof InFlightDisconnectError) throw new UnknownError('disconnected');
        const refused = e instanceof SqlError && e.code === '57P03' && e.status === 503;
        if (!refused || opts?.session !== undefined || this.closed || nowMs() + wait > deadline) throw e;
      }
      await new Promise((r) => setTimeout(r, wait));
      wait = Math.min(wait * 2, 500);
    }
  }

  private async sqlOnce(database: string, sql: string, params: readonly SqlParam[], opts?: SqlOptions): Promise<SqlAnswer> {
    if (this.closed) throw new ClosedError('the client is closed');
    const stale = Boolean(opts?.stale) && opts?.session === undefined;
    const minLsn = opts?.minLsn;
    const target = this.routeTarget(ROUTE_DB, database, stale);
    const peer = await this.peerFor(target);
    if (peer) {
      try {
        return await peer.sql(database, sql, params, opts?.session, stale, minLsn);
      } catch (e) {
        if (e instanceof InFlightDisconnectError) throw new UnknownError('disconnected');
        if (!(e instanceof ClosedError) || opts?.session !== undefined || this.closed) throw e;
      }
    }
    if (!this.socket) throw new ClosedError('disconnected');
    let frame: Uint8Array;
    const id = this.nextSearch++;
    frame = encodeSql(id, database, sql, params, opts?.session, stale, minLsn);
    if (frame.length - 4 > this.maxPayload) throw new RangeError(`request larger than ${this.maxPayload} bytes`);
    return new Promise((resolve, reject) => {
      this.sqls.set(id, { resolve, reject });
      this.socket!.write(frame);
    });
  }

  /** @internal Behind `DatabaseHandle.sqlStream`. */
  _sqlStream(database: string, query: string | Bound, values?: readonly SqlParam[], opts?: SqlOptions): SqlStream {
    const [sql, params] = resolveSql(query, values);
    const client = this;
    const stale = Boolean(opts?.stale) && opts?.session === undefined;
    const minLsn = opts?.minLsn;
    let active: SocketSqlStream | null = null;
    let cancelled = false;
    let session: string | undefined;
    let lsn: number | undefined;

    const cancel = () => {
      if (cancelled) return;
      cancelled = true;
      if (active) {
        active.cancel();
        active = null;
      }
    };

    async function* iterate(): AsyncIterableIterator<SqlRowBatch> {
      const deadline = nowMs() + 8_000;
      let wait = 50;
      let yieldedAny = false;
      try {
        for (;;) {
          if (cancelled) return;
          if (client.closed) throw new ClosedError('the client is closed');
          try {
            const target = client.routeTarget(ROUTE_DB, database, stale);
            const peer = await client.peerFor(target);
            if (cancelled) return;

            let inner: SocketSqlStream;
            if (peer) {
              inner = peer.sqlStream(database, sql, params, opts?.session, stale, minLsn);
            } else {
              if (!client.socket) throw new ClosedError('disconnected');
              const id = client.nextSearch++;
              const frame = encodeSql(id, database, sql, params, opts?.session, stale, minLsn);
              if (frame.length - 4 > client.maxPayload) {
                throw new RangeError(`request larger than ${client.maxPayload} bytes`);
              }
              const sock = client.socket;
              inner = new SocketSqlStream(() => {
                client.sqlStreams.delete(id);
                if (client.socket === sock && !client.closed) sock.write(encodeSqlCancel(id));
              });
              client.sqlStreams.set(id, inner);
              sock.write(frame);
            }
            active = inner;
            if (cancelled) {
              inner.cancel();
              active = null;
              return;
            }
            for await (const batch of inner) {
              yieldedAny = true;
              yield batch;
            }
            session = inner.session;
            lsn = inner.lsn;
            active = null;
            return;
          } catch (e) {
            active = null;
            if (cancelled) return;
            if (e instanceof InFlightDisconnectError) throw new UnknownError('disconnected');
            const refused = e instanceof SqlError && e.code === '57P03' && e.status === 503;
            if (yieldedAny || !refused || opts?.session !== undefined || client.closed || nowMs() + wait > deadline) {
              throw e;
            }
          }
          await new Promise((r) => setTimeout(r, wait));
          wait = Math.min(wait * 2, 500);
        }
      } finally {
        cancel();
      }
    }

    return {
      get session() {
        return session;
      },
      get lsn() {
        return lsn;
      },
      cancel,
      [Symbol.asyncIterator]() {
        return iterate();
      },
    };
  }

  /** Internal key-value request routed directly to leader or round-robin reader. */
  async kvRequest(name: string, op: KvOp, stale: boolean): Promise<KvReply> {
    const repeatable = op.op === 'get' || op.op === 'scan';
    const deadline = nowMs() + 8_000;
    let wait = 50;
    for (;;) {
      if (this.closed) throw new ClosedError('the client is closed');
      let reply: KvReply;
      try {
        const target = this.routeTarget(ROUTE_KV, name, stale);
        const peer = await this.peerFor(target);
        if (peer) {
          reply = await peer.kv(name, op);
        } else {
          if (!this.socket) throw new ClosedError('disconnected');
          const id = this.nextSearch++;
          const frame = encodeKv(id, name, op);
          reply = await new Promise((resolve, reject) => {
            this.kvs.set(id, { resolve, reject });
            this.socket!.write(frame);
          });
        }
      } catch (e) {
        if (e instanceof InFlightDisconnectError && !repeatable) throw new UnknownError('disconnected');
        if (!(e instanceof ClosedError) || this.closed || nowMs() + wait > deadline) {
          throw e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
        }
        await new Promise((r) => setTimeout(r, wait));
        wait = Math.min(wait * 2, 500);
        continue;
      }
      if (reply.kind !== 'error') return reply;
      if ((reply.code === KV_UNAVAILABLE || reply.code === KV_MOVED) && nowMs() + wait <= deadline) {
        await new Promise((r) => setTimeout(r, wait));
        wait = Math.min(wait * 2, 500);
        continue;
      }
      throw new KvError(reply.message, reply.code);
    }
  }

  /** Internal queue request routed directly to the queue leader when known. */
  async queueRequest(queue: string, op: QueueOp, repeatable = true): Promise<QueueReply> {
    const deadline = nowMs() + 8_000;
    let wait = 50;
    for (;;) {
      if (this.closed) throw new ClosedError('the client is closed');
      let reply: QueueReply;
      try {
        const target = queue ? this.routeTarget(ROUTE_QUEUE, queue, false) : null;
        const peer = await this.peerFor(target);
        if (peer) {
          reply = await peer.queue(queue, op);
        } else {
          if (!this.socket) throw new ClosedError('disconnected');
          const id = this.nextSearch++;
          const frame = encodeQueue(id, queue, op);
          reply = await new Promise((resolve, reject) => {
            this.queues.set(id, { resolve, reject });
            this.socket!.write(frame);
          });
        }
      } catch (e) {
        if (e instanceof InFlightDisconnectError && !repeatable) throw new UnknownError('disconnected');
        if (!(e instanceof ClosedError) || !repeatable || this.closed || nowMs() + wait > deadline) {
          throw e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
        }
        await new Promise((r) => setTimeout(r, wait));
        wait = Math.min(wait * 2, 500);
        continue;
      }
      if (reply.kind !== 'error') return reply;
      if ((reply.code === KV_UNAVAILABLE || reply.code === KV_MOVED) && nowMs() + wait <= deadline) {
        await new Promise((r) => setTimeout(r, wait));
        wait = Math.min(wait * 2, 500);
        continue;
      }
      throw new QueueError(reply.message, reply.code);
    }
  }

  async lock(name: string, opts: LockOptions = {}): Promise<Lock | null> {
    const reply = await this.lockRequest(lockAcquireOp(name, opts), false);
    if (reply.kind === 'busy') return null;
    if (reply.kind !== 'granted') throw new LockError('unexpected reply', 0);
    return this.held(name, reply.token, reply.leaseMs, opts.onLost);
  }

  /** List held and waited locks in this namespace, optionally filtered by name prefix. */
  async listLocks(prefix = ''): Promise<LockInfo[]> {
    const reply = await this.lockRequest({ op: 'list', prefix }, true);
    if (reply.kind !== 'list') throw new LockError('unexpected reply', 0);
    return reply.locks;
  }

  async lockSession(opts: LockSessionOptions = {}): Promise<LockSession> {
    const leaseMs = Math.max(1, Math.round(opts.leaseMs ?? 15_000));
    const owner = opts.owner ?? '';
    const reply = await this.lockRequest({ op: 'openSession', leaseMs, owner }, false);
    if (reply.kind !== 'session') throw new LockError('unexpected reply', 0);
    const id = reply.id;
    const effectiveLease = reply.leaseMs;
    let lost = false;
    let closed = false;
    let renewing = false;
    let expiresAt = nowMs() + effectiveLease;
    const listeners = new Set<() => void>();
    const markLost = () => {
      if (lost) return;
      lost = true;
      clearInterval(timer);
      if (!closed) opts.onLost?.();
      for (const fn of listeners) fn();
      listeners.clear();
    };
    const isLost = () => {
      if (!lost && nowMs() >= expiresAt) markLost();
      return lost;
    };
    const timer = setInterval(async () => {
      if (closed || lost || renewing) return;
      if (nowMs() >= expiresAt) {
        markLost();
        return;
      }
      renewing = true;
      const attemptAt = nowMs();
      try {
        await this.lockRequest({ op: 'renewSession', id }, true);
        if (!lost && !closed) expiresAt = attemptAt + effectiveLease;
      } catch (e) {
        if ((e instanceof LockError && e.code === LOCK_NOT_FOUND) || nowMs() >= expiresAt) markLost();
      } finally {
        renewing = false;
      }
    }, Math.max(1, Math.floor(effectiveLease / 3)));
    (timer as { unref?: () => void }).unref?.();
    return {
      id,
      get lost() {
        return isLost();
      },
      lock: async (name: string, lockOpts: SessionLockOptions = {}): Promise<Lock | null> => {
        if (isLost() || closed) throw new LockError('the lock session is not active', LOCK_NOT_FOUND);
        const full: LockOptions =
          lockOpts.mode === 'read'
            ? { mode: 'read', leaseMs: effectiveLease, waitMs: lockOpts.waitMs, owner: lockOpts.owner ?? owner }
            : {
                mode: 'write',
                maxWriters: lockOpts.maxWriters,
                leaseMs: effectiveLease,
                waitMs: lockOpts.waitMs,
                owner: lockOpts.owner ?? owner,
              };
        const r = await this.lockRequest(lockAcquireOp(name, full, id), false);
        if (r.kind === 'busy') return null;
        if (r.kind !== 'granted') throw new LockError('unexpected reply', 0);
        let released = false;
        const cb = () => {
          if (!released) lockOpts.onLost?.();
        };
        if (lockOpts.onLost) listeners.add(cb);
        return {
          name,
          token: r.token,
          get lost() {
            return isLost();
          },
          release: async () => {
            if (released) return;
            released = true;
            if (lockOpts.onLost) listeners.delete(cb);
            if (isLost()) return;
            try {
              await this.lockRequest({ op: 'release', name, token: r.token }, true);
            } catch (e) {
              if (!(e instanceof LockError && e.code === LOCK_NOT_FOUND)) throw e;
            }
          },
        };
      },
      close: async () => {
        if (closed) return;
        closed = true;
        markLost();
        try {
          await this.lockRequest({ op: 'closeSession', id }, true);
        } catch (e) {
          if (!(e instanceof LockError && e.code === LOCK_NOT_FOUND)) throw e;
        }
      },
    };
  }

  private held(name: string, token: bigint, leaseMs: number, onLost?: () => void): Lock {
    let lost = false;
    let released = false;
    let renewing = false;
    let expiresAt = nowMs() + leaseMs;
    const markLost = () => {
      if (lost || released) return;
      lost = true;
      clearInterval(timer);
      onLost?.();
    };
    const timer = setInterval(async () => {
      if (released || lost || renewing) return;
      if (nowMs() >= expiresAt) {
        markLost();
        return;
      }
      renewing = true;
      const attemptAt = nowMs();
      try {
        await this.lockRequest({ op: 'renew', name, token }, true);
        if (!lost && !released) expiresAt = attemptAt + leaseMs;
      } catch (e) {
        if ((e instanceof LockError && e.code === LOCK_NOT_FOUND) || nowMs() >= expiresAt) markLost();
      } finally {
        renewing = false;
      }
    }, Math.max(1, Math.floor(leaseMs / 3)));
    (timer as { unref?: () => void }).unref?.();
    return {
      name,
      token,
      get lost() {
        if (!lost && !released && nowMs() >= expiresAt) markLost();
        return lost;
      },
      release: async () => {
        if (released) return;
        released = true;
        clearInterval(timer);
        try {
          await this.lockRequest({ op: 'release', name, token }, true);
        } catch (e) {
          if (!(e instanceof LockError && e.code === LOCK_NOT_FOUND)) throw e;
        }
      },
    };
  }

  private async lockRequest(op: LockOp, repeatable: boolean): Promise<LockReply> {
    const canRepeat = repeatable || (op.op !== 'acquire' && op.op !== 'openSession');
    const deadline = nowMs() + 20_000;
    let backoff = 50;
    for (;;) {
      let retry: Error;
      try {
        const reply = await this.lockOnce(op);
        if (reply.kind !== 'error') return reply;
        if (reply.code !== LOCK_UNAVAILABLE && reply.code !== LOCK_MOVED) {
          throw new LockError(reply.message, reply.code);
        }
        retry = new LockError(reply.message, reply.code);
      } catch (e) {
        if (e instanceof InFlightDisconnectError && !canRepeat) throw new UnknownError('disconnected');
        if (!(e instanceof ClosedError) || this.closed) throw e;
        retry = e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
      }
      if (nowMs() + backoff > deadline) throw retry;
      await new Promise((resolve) => setTimeout(resolve, backoff));
      backoff = Math.min(backoff * 2, 500);
    }
  }

  private async lockOnce(op: LockOp): Promise<LockReply> {
    if (this.closed) throw new ClosedError('the client is closed');
    const target = this.routeTarget(ROUTE_LOCKS, '', false);
    const peer = await this.peerFor(target);
    if (peer) return peer.lock(op);
    if (!this.socket) throw new ClosedError('disconnected');
    const id = this.nextSearch++;
    return new Promise((resolve, reject) => {
      this.locks.set(id, { resolve, reject });
      this.socket!.write(encodeLock(id, op));
    });
  }

  /**
   * Publish to `subject` later: after `opts.delay` ms, or at `opts.at`. The namespace's timers keep it
   * (durably, replicated) and publish it when due like `publishStored`, with the header `ldp-tick`.
   * Never early. A non-empty `opts.msgId` replaces a delayed message waiting with that id.
   */
  async publishDelayed(
    subject: string,
    payload: Uint8Array | string = EMPTY_BYTES,
    opts: DelayOptions = {},
  ): Promise<DelayedResult> {
    if (this.closed) throw new ClosedError('the client is closed');
    const bytes = typeof payload === 'string' ? utf8.encode(payload) : payload;
    if (bytes.length > this.maxPayload) throw new RangeError(`payload larger than ${this.maxPayload} bytes`);
    const h = opts.headers;
    const headers = !h ? EMPTY_HEADERS : Array.isArray(h) ? h : Object.entries(h);
    const at = opts.at === undefined ? null : toTimestampDate(opts.at);
    const reply = await this.timerRequest({
      op: 'delay',
      subject,
      reply: opts.reply ?? '',
      msgId: opts.msgId ?? '',
      headers,
      payload: bytes,
      delayMs: Math.max(0, opts.delayMs ?? 0),
      at,
      sync: Boolean(opts.sync),
    });
    if (reply.kind !== 'delayed') throw new TimerError('unexpected reply', 0);
    return { at: reply.at, replaced: reply.replaced };
  }

  /** Take back the delayed message waiting with `msgId`: `false` if none was. */
  async cancelDelayed(msgId: string): Promise<boolean> {
    const reply = await this.timerRequest({ op: 'cancel', msgId });
    if (reply.kind !== 'cancelled') throw new TimerError('unexpected reply', 0);
    return reply.found;
  }

  private async timerRequest(op: TimerOp): Promise<TimerReply> {
    const repeatable = op.op === 'cancel' || (op.op === 'delay' && op.msgId.length > 0);
    const deadline = nowMs() + 10_000;
    let backoff = 50;
    for (;;) {
      if (this.closed) throw new ClosedError('the client is closed');
      let retry: Error;
      try {
        if (!this.socket) throw new ClosedError('disconnected');
        const socket = this.socket;
        const id = this.nextSearch++;
        const reply = await new Promise<TimerReply>((resolve, reject) => {
          this.timers.set(id, { resolve, reject });
          socket.write(encodeTimer(id, op));
        });
        if (reply.kind !== 'error') return reply;
        if (reply.code !== KV_UNAVAILABLE) throw new TimerError(reply.message, reply.code);
        retry = new TimerError(reply.message, reply.code);
      } catch (e) {
        if (e instanceof InFlightDisconnectError && !repeatable) throw new UnknownError('disconnected');
        if (!(e instanceof ClosedError) || this.closed) throw e;
        retry = e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
      }
      if (nowMs() + backoff > deadline) throw retry;
      await new Promise((resolve) => setTimeout(resolve, backoff));
      backoff = Math.min(backoff * 2, 500);
    }
  }

  /**
   * Open a handle to schedule `name` in this namespace: create or update it,
   * inspect it, pause and resume it, run it now, or delete it.
   */
  schedule(name: string): ScheduleHandle {
    return new ScheduleHandle(this, name);
  }

  /** List this namespace's schedules, with their state. */
  async listSchedules(): Promise<ScheduleInfo[]> {
    const answer = await this.adminRequest('GET', '/schedules');
    if (!answer.ok) throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json() as { schedules?: Record<string, unknown>[] };
    return (data.schedules ?? []).map(parseScheduleInfo);
  }

  /** @deprecated Use `schedule(name).ensure(…)`. */
  ensureSchedule(name: string, spec: ScheduleSpec): Promise<AppliedSchedule> {
    return this.schedule(name).ensure(spec);
  }

  /** @deprecated Use `schedule(name).delete()`. */
  deleteSchedule(name: string): Promise<boolean> {
    return this.schedule(name).delete();
  }

  /** @deprecated Use `schedule(name).pause()`. */
  pauseSchedule(name: string): Promise<ScheduleInfo> {
    return this.schedule(name).pause();
  }

  /** @deprecated Use `schedule(name).resume()`. */
  resumeSchedule(name: string): Promise<ScheduleInfo> {
    return this.schedule(name).resume();
  }

  /** @deprecated Use `schedule(name).run()`. */
  runSchedule(name: string): Promise<ScheduleInfo> {
    return this.schedule(name).run();
  }

  /** Subscribe to a subject or pattern (`*` matches one token, `>` the rest). */
  subscribe(pattern: string, handler: (msg: Message) => void): Subscription {
    if (this.closed) throw new ClosedError('the client is closed');
    const sid = this.nextSid++;
    this.subs.set(sid, { pattern, handler });
    if (this.socket) this.socket.write(encodeSub(sid, pattern));
    return {
      unsubscribe: () => {
        if (this.subs.delete(sid) && this.socket) this.socket.write(encodeUnsub(sid));
      },
    };
  }

  /** Resolves when the server has processed everything sent so far. */
  flush(): Promise<void> {
    if (this.closed) return Promise.reject(new ClosedError('the client is closed'));
    return new Promise((resolve, reject) => {
      this.flushes.push({ resolve, reject });
      if (this.socket) this.socket.write(PING);
      else this.pending.push(PING);
    });
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.failFlushes(new ClosedError('the client is closed'));
    for (const waiting of [...this.replies.values()]) waiting.reject(new ClosedError('the client is closed'));
    this.failSearches(new ClosedError('the client is closed'));
    for (const peer of this.peers.values()) peer.close();
    this.peers.clear();
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      await new Promise<void>((resolve) => socket.end(resolve));
      socket.destroy();
    }
    this.opts.onStatus?.('closed');
  }

  private send(frame: Uint8Array) {
    if (this.socket) {
      this.socket.write(frame);
    } else {
      if (this.pending.length >= (this.opts.maxPending ?? 10_000)) {
        throw new ClosedError('disconnected, and too many messages are waiting');
      }
      this.pending.push(frame);
    }
  }

  private auth(): Auth {
    const { token, user, password } = this.opts;
    if (token) return { token };
    if (user && password != null) return { user, password };
    throw new Error('give a token, or a user and password');
  }

  /** Connect and authenticate to one of the known nodes (see [[connectOrder]]). */
  private establish(): Promise<Session> {
    return this.handshakeFirst(connectOrder(this.opts.seeds, this.known, false, this.lastGood), (a) => {
      this.lastGood = a;
    });
  }

  /** The first of `candidates` that connects and authenticates. */
  private async handshakeFirst(candidates: string[], connected: (addr: string) => void): Promise<Session> {
    let last = 'no nodes';
    let rateLimited: string | null = null;
    let incompatible: string | null = null;
    for (const addr of candidates) {
      try {
        const session = await this.handshake(addr);
        connected(addr);
        return session;
      } catch (e) {
        if (e instanceof RefusedError) throw e;
        if (e instanceof RateLimitedError) rateLimited = `${addr}: ${e.message}`;
        else if (e instanceof IncompatibleVersionError) incompatible = `${addr}: ${e.message}`;
        else last = `${addr}: ${(e as Error).message}`;
      }
    }
    if (rateLimited) throw new RateLimitedError(rateLimited);
    if (incompatible) throw new IncompatibleVersionError(incompatible);
    throw new UnreachableError(`no node could be reached: ${last}`);
  }

  private async handshake(addr: string): Promise<Session> {
    const { host, port } = parseAddr(addr);
    const auth = this.auth();
    const timeout = this.opts.connectTimeoutMs ?? 3000;
    const deadline = nowMs() + timeout;
    const ca = await rootFor(host, port, this.opts.pin!, timeout);
    const remaining = deadline - nowMs();
    if (remaining <= 0) throw new Error('timed out');
    return new Promise((resolve, reject) => {
      // TLS 1.3 only; the node's certificate must chain to the pinned root.
      const socket = tlsConnect({ host, port, ca, servername: SERVER_NAME, minVersion: 'TLSv1.3', ecdhCurve: KEY_EXCHANGE });
      socket.setNoDelay(true);
      const splitter = new FrameSplitter();
      const fail = (e: Error) => {
        clearTimeout(timer);
        socket.destroy();
        reject(e);
      };
      const timer = setTimeout(() => fail(new Error('timed out')), remaining);
      socket.once('secureConnect', () => socket.write(encodeConnect(this.opts.namespace, auth, this.opts.name ?? '')));
      socket.once('error', fail);
      socket.once('close', () => fail(new Error('closed during the handshake')));
      socket.once('data', (chunk: Buffer) => {
        try {
          const frames = splitter.push(chunk);
          const first = frames[0] ? decode(frames[0]) : null;
          if (first?.type === 'connected') {
            if (first.version < MIN_VERSION || first.version > VERSION) {
              fail(
                new IncompatibleVersionError(
                  `server negotiated unsupported protocol version ${first.version} (client supports ${MIN_VERSION}..=${VERSION})`,
                ),
              );
              return;
            }
            if ((first.features & ~FEATURES) !== 0n) {
              fail(
                new IncompatibleVersionError(
                  `server negotiated unsupported feature bits 0x${first.features.toString(16)} (client supports 0x${FEATURES.toString(16)})`,
                ),
              );
              return;
            }
            clearTimeout(timer);
            socket.removeAllListeners();
            resolve({ socket, connected: first, splitter, extra: frames.slice(1) });
          } else if (first?.type === 'err' && first.code === ERR_AUTH) {
            fail(new RefusedError(first.message));
          } else if (first?.type === 'err' && first.code === ERR_RATE_LIMITED) {
            fail(new RateLimitedError(first.message));
          } else if (first?.type === 'err' && first.code === ERR_VERSION) {
            fail(new IncompatibleVersionError(first.message));
          } else {
            fail(new Error(first?.type === 'err' ? first.message : 'unexpected answer to CONNECT'));
          }
        } catch (e) {
          fail(e as Error);
        }
      });
    });
  }

  private attach({ socket, connected, splitter, extra }: Session) {
    this.cluster = connected.cluster;
    this.node = connected.node;
    this.role = connected.role;
    this.maxPayload = connected.maxPayload;
    this.protocolVersion = connected.version;
    this.known = connected.nodes;
    this.socket = socket;
    for (const raw of extra) {
      try {
        this.handle(decode(raw));
      } catch {
        socket.destroy();
      }
    }
    socket.on('data', (chunk: Buffer) => {
      try {
        for (const frame of splitter.push(chunk)) this.handle(decode(frame));
      } catch {
        socket.destroy();
      }
    });
    socket.on('error', () => {});
    socket.on('close', () => this.lost(socket));
    for (const [sid, sub] of this.subs) socket.write(encodeSub(sid, sub.pattern));
    for (const frame of this.pending.splice(0)) socket.write(frame);
  }

  private handle(frame: Frame) {
    switch (frame.type) {
      case 'msg': {
        const { subject, reply, headers, payload } = frame;
        this.subs.get(frame.sid)?.handler({
          subject,
          reply,
          headers,
          payload,
          text: () => text.decode(payload),
          header: (name) => {
            const lower = name.toLowerCase();
            return headers.find(([n]) => n.toLowerCase() === lower)?.[1];
          },
          respond: (answer = EMPTY_BYTES, opts?: PublishOptions) => {
            if (!reply) return false;
            this.publish(reply, answer, opts);
            return true;
          },
        });
        break;
      }
      case 'pong':
        this.flushes.shift()?.resolve();
        break;
      case 'search': {
        const waiting = this.searches.get(frame.id);
        this.searches.delete(frame.id);
        waiting?.resolve(frame.body);
        break;
      }
      case 'search_chunk':
        dispatchSearchChunk(frame.id, frame.flags, frame.body, this.searches);
        break;
      case 'sql':
        dispatchSqlResp(frame.id, frame.status, frame.body, this.sqls, this.sqlStreams);
        break;
      case 'admin': {
        const waiting = this.admins.get(frame.id);
        this.admins.delete(frame.id);
        const body = frame.body;
        waiting?.resolve({
          status: frame.status,
          body,
          ok: frame.status >= 200 && frame.status < 300,
          text: () => text.decode(body),
          json: () => JSON.parse(text.decode(body)),
        });
        break;
      }
      case 'sql_chunk':
        dispatchSqlChunk(frame.id, frame.kind, frame.body, this.sqls, this.sqlStreams);
        break;
      case 'lock': {
        const waiting = this.locks.get(frame.id);
        this.locks.delete(frame.id);
        waiting?.resolve(frame.reply);
        break;
      }
      case 'timer': {
        const waiting = this.timers.get(frame.id);
        this.timers.delete(frame.id);
        waiting?.resolve(frame.reply);
        break;
      }
      case 'kv': {
        const waiting = this.kvs.get(frame.id);
        this.kvs.delete(frame.id);
        waiting?.resolve(frame.reply);
        break;
      }
      case 'queue': {
        const waiting = this.queues.get(frame.id);
        this.queues.delete(frame.id);
        waiting?.resolve(frame.reply);
        break;
      }
      case 'ping':
        this.socket?.write(PONG);
        break;
      case 'nodes':
        this.known = frame.nodes;
        break;
      case 'routes':
        this.applyRoutes(frame.epoch, frame.routes);
        break;
      case 'err':
        this.lastError = frame.message;
        if (frame.code === ERR_PERMISSION || frame.code === ERR_SUBJECT) this.opts.onError?.(frame.message);
        else this.socket?.destroy();
        break;
    }
  }

  /** Requests in flight when the connection goes have no answer coming. */
  private failSearches(e: Error) {
    for (const waiting of this.searches.values()) waiting.reject(e);
    this.searches.clear();
    for (const waiting of this.admins.values()) waiting.reject(e);
    this.admins.clear();
    for (const waiting of this.locks.values()) waiting.reject(e);
    this.locks.clear();
    for (const waiting of this.timers.values()) waiting.reject(e);
    this.timers.clear();
    for (const waiting of this.kvs.values()) waiting.reject(e);
    this.kvs.clear();
    for (const waiting of this.queues.values()) waiting.reject(e);
    this.queues.clear();
    for (const waiting of this.sqls.values()) waiting.reject(e);
    this.sqls.clear();
    for (const stream of this.sqlStreams.values()) stream.fail(e);
    this.sqlStreams.clear();
  }

  private failFlushes(e: Error) {
    for (const flush of this.flushes.splice(0)) flush.reject(e);
    this.pending = this.pending.filter((frame) => frame !== PING);
  }

  private lost(socket: Socket) {
    if (this.socket !== socket || this.closed) return;
    this.socket = null;
    this.failFlushes(new ClosedError('disconnected'));
    this.failSearches(new InFlightDisconnectError('disconnected'));
    this.opts.onStatus?.('reconnecting', this.lastError ?? undefined);
    void this.reconnect();
  }

  private async reconnect() {
    let backoff = 100;
    while (!this.closed) {
      try {
        const session = await this.establish();
        if (this.closed) return session.socket.destroy();
        this.attach(session);
        this.opts.onStatus?.('connected');
        return;
      } catch (e) {
        if (e instanceof RefusedError || e instanceof IncompatibleVersionError) {
          this.closed = true;
          this.lastError = e.message;
          this.opts.onStatus?.('closed', e.message);
          return;
        }
        if (e instanceof RateLimitedError) {
          // The server's cooldown starts at 500 ms; spread the retries of
          // connections that were refused together.
          backoff = Math.max(backoff, 500);
          backoff += backoff * Math.random() * 0.5;
        }
        await new Promise((resolve) => setTimeout(resolve, backoff));
        backoff = Math.min(backoff * 2, 2000);
      }
    }
  }
}

async function runInSnapshot<T>(
  catalog: CatalogHandle,
  take: () => Promise<{ id: string; idleTimeoutMs: number }>,
  close: (id: string) => Promise<unknown>,
  fn: (snap: sw.CatalogSnapshot) => Promise<T>,
): Promise<T> {
  const { id, idleTimeoutMs } = await take();
  try {
    return await fn({
      id,
      idleTimeoutMs,
      collection: (name) => {
        const live = catalog.collection(name);
        return {
          catalog: live.catalog,
          name: live.name,
          search: (query = {}) => live.search({ ...query, snapshot: id }),
        };
      },
    });
  } finally {
    // One that cannot be closed ends by itself.
    await close(id).catch(() => {});
  }
}

export class CatalogHandle implements sw.Catalog {
  constructor(
    private readonly client: Client,
    readonly name: string,
  ) {}

  listCollections(): Promise<sw.CollectionInfo[]> {
    return this.client._listCollections(this.name);
  }

  getCollection(name: string): Promise<sw.CollectionInfo | null> {
    return this.client._getCollection(this.name, name);
  }

  ensureCollection(name: string, spec: sw.CollectionSpec): Promise<sw.AppliedCollection> {
    return this.client._ensureCollection(this.name, name, spec);
  }

  diffSchema(name: string, spec: sw.CollectionSpec): Promise<sw.SchemaDiff> {
    return this.client._diffSchema(this.name, name, spec);
  }

  deleteCollection(name: string): Promise<boolean> {
    return this.client._deleteCollection(this.name, name);
  }

  snapshot<T>(fn: (snap: sw.CatalogSnapshot) => Promise<T>): Promise<T> {
    return runInSnapshot(
      this,
      () => this.client._createSnapshot(this.name),
      (id) => this.client._closeSnapshot(this.name, id),
      fn,
    );
  }

  collection(name: string): sw.Collection {
    return new CollectionHandle(this.client, this.name, name);
  }
}

export class CollectionHandle implements sw.Collection {
  constructor(
    private readonly client: Client,
    readonly catalog: string,
    readonly name: string,
  ) {}

  ensure(spec: sw.CollectionSpec): Promise<sw.AppliedCollection> {
    return this.client._ensureCollection(this.catalog, this.name, spec);
  }

  diffSchema(spec: sw.CollectionSpec): Promise<sw.SchemaDiff> {
    return this.client._diffSchema(this.catalog, this.name, spec);
  }

  info(): Promise<sw.CollectionInfo | null> {
    return this.client._getCollection(this.catalog, this.name);
  }

  async waitReady(opts?: sw.WaitReadyOptions): Promise<sw.CollectionInfo> {
    const timeoutMs = opts?.timeoutMs ?? 30_000;
    const pollMs = Math.max(1, opts?.pollIntervalMs ?? 100);
    const deadline = nowMs() + timeoutMs;
    for (;;) {
      const info = await this.info();
      if (!info) {
        throw new sw.SearchError(sw.SEARCH_NOT_FOUND, `collection '${this.catalog}.${this.name}' does not exist`);
      }
      if (!info.reindexing) return info;
      const rem = deadline - nowMs();
      if (rem <= 0) {
        throw new TimeoutError('timed out waiting for collection to be ready');
      }
      await new Promise((r) => setTimeout(r, Math.min(pollMs, rem)));
    }
  }

  search<T = Record<string, unknown>>(query: sw.SearchQuery = {}): Promise<sw.SearchResult<T>> {
    return this.client._searchCollection<T>(this.catalog, this.name, query);
  }

  get<T = Record<string, unknown>>(id: string): Promise<T | null> {
    return this.client._getDoc<T>(this.catalog, this.name, id);
  }

  upsert<T = Record<string, unknown>>(doc: Uint8Array | string | object): Promise<T> {
    return this.client._upsertDoc<T>(this.catalog, this.name, doc);
  }

  patch<T = Record<string, unknown>>(id: string, patch: Uint8Array | string | object): Promise<T> {
    return this.client._patchDoc<T>(this.catalog, this.name, id, patch);
  }

  delete(id: string): Promise<boolean> {
    return this.client._deleteDoc(this.catalog, this.name, id);
  }

  deleteWhere(opts: sw.DeleteWhereOptions): Promise<number> {
    return this.client._deleteWhere(this.catalog, this.name, opts);
  }

  import(docs: readonly (Uint8Array | string | object)[]): Promise<sw.ImportItemResult[]> {
    return this.client._importDocs(this.catalog, this.name, docs);
  }
}

export const connect = Client.connect;
