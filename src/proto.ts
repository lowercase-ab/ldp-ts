// The ldp wire protocol: length-prefixed binary frames over TCP. The
// reference is the Rust client's `proto.rs`; keep the two in step.
//
//   frame   = u32 length (big endian, of everything after it) | u8 type | body
//   str     = u16 length | UTF-8 bytes
//   nodes   = u16 count | (str name | u8 n | (str client host:port)*n | u8 roles)*
//             roles: bits 1 kv, 2 queue, 4 search, 8 db
//   routes  = u64 epoch | u16 count | (u8 component | str name | str leader | u16 reader count | str reader*)*
//             component: 1 kv, 2 queue, 3 locks, 4 db, 5 search
//   headers = u16 count | (str name | str value)*
//   reply   = str subject to reply to, empty for none
//
//   PUB = str subject | reply | headers | payload;  MSG = u32 sid | str subject | reply | headers | payload
//   KV_REQ = u32 id | str kv | op (bit 0x80 on PUT/DELETE/BATCH: sync);  KV_RESP = u32 id | reply
//   Q_REQ = u32 id | str queue | op (bit 0x80 on PUBLISH/ACK: sync);  Q_RESP = u32 id | reply
//   SEARCH_REQ = u32 id | SearchOp bytes;  SEARCH_RESP = u32 id | SearchReply bytes
//   SEARCH_CHUNK = u32 id | u8 flags (bit 0: final) | chunk bytes
//   blob = u32 length | bytes
//   SQL_REQ = u32 id | str database | blob body;  SQL_RESP = u32 id | u16 status | blob body
//     (bodies as in ldp/crates/client/src/sqlwire.rs: encodeSql and decodeSqlAnswer)
//   LOCK_REQ = u32 id | op;  LOCK_RESP = u32 id | reply
//     op    = u8 1 (acquire) | str name | u8 mode (1 read, 2 write) | u32 lease ms | u32 wait ms | str owner
//           | u8 2 (renew) | str name | u64 token  |  u8 3 (release) | str name | u64 token
//     reply = u8 0 | u8 code | str message  |  u8 1 | u64 token | u32 lease ms  |  u8 2 (busy)  |  u8 3 (ok)
//   TIMER_REQ = u32 id | op;  TIMER_RESP = u32 id | reply
//     op    = u8 1 (delay, bit 0x80: sync) | str subject | reply | str msg id | headers | blob payload
//               | u64 delay ms | u64 at ms (0: use the delay)  |  u8 2 (cancel) | str msg id
//     reply = u8 0 | u8 code | str message  |  u8 1 | u64 at ms | u8 replaced  |  u8 2 | u8 found

export const VERSION = 21;
/** Oldest binary protocol version this client still speaks. */
export const MIN_VERSION = 19;
/** Protocol version that switched wire timestamps from seconds/ms to `i64` UTC microseconds. */
export const VERSION_TIMESTAMPS_US = 21;

/** Input accepted when specifying a point in time (`Date`, RFC 3339 string, or epoch ms). */
export type TimestampInput = Date | string | number;

const US_THRESHOLD_NUM = 100_000_000_000_000;
const US_THRESHOLD_BIG = 100_000_000_000_000n;

/**
 * Decode an LDP timestamp from RFC 3339 text, numeric epoch microseconds (`>= 1e14`),
 * or legacy Unix seconds (`legacyIsMs = false`) / milliseconds (`legacyIsMs = true`) into a `Date`.
 */
export function parseTimestamp(value: unknown, legacyIsMs = false): Date {
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const s = value.trim();
    if (s.length === 0) return new Date(0);
    if (/^-?\d+$/.test(s)) {
      const n = BigInt(s);
      const abs = n < 0n ? -n : n;
      if (abs >= US_THRESHOLD_BIG) {
        const ms = n >= 0n ? n / 1000n : (n - 999n) / 1000n;
        return new Date(Number(ms));
      }
      return new Date(Number(legacyIsMs ? n : n * 1000n));
    }
    const ms = Date.parse(s);
    return Number.isNaN(ms) ? new Date(0) : new Date(ms);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return new Date(0);
    if (Math.abs(value) >= US_THRESHOLD_NUM) {
      return new Date(Math.floor(value / 1000));
    }
    return new Date(legacyIsMs ? value : value * 1000);
  }
  if (typeof value === 'bigint') {
    const abs = value < 0n ? -value : value;
    if (abs >= US_THRESHOLD_BIG) {
      const ms = value >= 0n ? value / 1000n : (value - 999n) / 1000n;
      return new Date(Number(ms));
    }
    return new Date(Number(legacyIsMs ? value : value * 1000n));
  }
  return new Date(0);
}

/** Decode an optional LDP timestamp (`null` / `undefined` / `""` / `0` becomes `null`). */
export function parseOptTimestamp(value: unknown, legacyIsMs = false): Date | null {
  if (value === null || value === undefined || value === '' || value === 0 || value === 0n) {
    return null;
  }
  const d = parseTimestamp(value, legacyIsMs);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Validate and normalize a user-supplied `TimestampInput` (`Date`, RFC 3339 string, or epoch ms) into a `Date`. */
export function toTimestampDate(input: TimestampInput): Date {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) throw new RangeError('invalid timestamp');
    return input;
  }
  if (typeof input === 'string') {
    const ms = Date.parse(input);
    if (Number.isNaN(ms)) throw new RangeError(`invalid timestamp: ${input}`);
    return new Date(ms);
  }
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) throw new RangeError(`invalid timestamp: ${input}`);
    return new Date(Math.trunc(input));
  }
  throw new RangeError('invalid timestamp');
}

/** Convert a `TimestampInput` to signed UTC microseconds since `1970-01-01T00:00:00Z`. */
export function toUnixMicros(input: TimestampInput): bigint {
  if (typeof input === 'string') {
    const ms = Date.parse(input);
    if (Number.isNaN(ms)) throw new RangeError(`invalid timestamp: ${input}`);
    const m = /\.(\d+)(?:Z|[+-]\d{2}:?\d{2})?$/i.exec(input.trim());
    let subMsUs = 0;
    if (m && m[1] && m[1].length > 3) {
      subMsUs = Number(m[1].slice(3, 6).padEnd(3, '0'));
    }
    return BigInt(Math.floor(ms)) * 1000n + BigInt(subMsUs);
  }
  return BigInt(Math.trunc(toTimestampDate(input).getTime())) * 1000n;
}

/** Format a `TimestampInput` as a UTC RFC 3339 string. */
export function toRfc3339(input: TimestampInput): string {
  return toTimestampDate(input).toISOString();
}
/** Capability bit: server supports `SQL_FLAG_BEGIN` (piggybacked `BEGIN` on first SQL statement). */
export const FEAT_SQL_BEGIN = 1n;
/** Capability bit: server accepts `T_TRACE` (`0x07`) W3C traceparent prefix frames. */
export const FEAT_TRACE = 2n;
/** Optional capability flags this client supports. */
export const FEATURES = FEAT_SQL_BEGIN;
/** High bit on KV/queue write op bytes: force WAL `fdatasync` on leader and all in-sync replicas. */
export const OP_SYNC = 0x80;
/** Where inboxes live: `_INBOX.<unique>.` and a token per request. */
export const INBOX_PREFIX = '_INBOX.';
/** Synthetic status header sent on a reply subject when a request fails immediately on the broker. */
export const STATUS_HEADER = 'ldp-status';
/** Value of `STATUS_HEADER` when nobody subscribes to the subject and no queue collects it. */
export const STATUS_NO_RESPONDERS = '503';

/** A new inbox prefix, unique to its caller: `_INBOX.<22 random characters>`. */
export function newInbox(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const random = crypto.getRandomValues(new Uint8Array(22));
  return INBOX_PREFIX + Array.from(random, (b) => chars[b % chars.length]).join('');
}

export const T_CONNECT = 0x01;
export const T_PUB = 0x02;
export const T_SUB = 0x03;
export const T_UNSUB = 0x04;
export const T_PING = 0x05;
export const T_PONG = 0x06;
export const T_TRACE = 0x07;
export const T_CONNECTED = 0x10;
export const T_MSG = 0x11;
export const T_NODES = 0x12;
export const T_ERR = 0x13;
export const T_ROUTES = 0x14;
export const T_KV_REQ = 0x20;
export const T_KV_RESP = 0x21;
export const T_Q_REQ = 0x22;
export const T_Q_RESP = 0x23;
export const T_SEARCH_REQ = 0x24;
export const T_SEARCH_RESP = 0x25;
export const T_LOCK_REQ = 0x26;
export const T_LOCK_RESP = 0x27;
export const T_SQL_REQ = 0x28;
export const T_SQL_RESP = 0x29;
export const T_SQL_CHUNK = 0x2a;
export const T_SQL_CANCEL = 0x2b;
export const T_ADMIN_REQ = 0x2c;
export const T_ADMIN_RESP = 0x2d;
export const T_SEARCH_CHUNK = 0x2e;
export const T_TIMER_REQ = 0x2f;
export const T_TIMER_RESP = 0x30;
/** The latest a delayed message can be due: 30 days ahead. */
export const MAX_DELAY_MS = 30 * 24 * 3600 * 1000;
/** Header on a delayed or scheduled message: UTC RFC 3339 timestamp when due (or legacy ms). */
export const TICK_HEADER = 'ldp-tick';
/** Header on a scheduled message: the schedule's name. */
export const SCHEDULE_HEADER = 'ldp-schedule';
/** Header carrying the source key-value name on a KV-published message. */
export const KV_HEADER = 'ldp-kv';
/** Header carrying the UTF-8 key on a KV-published message (see `KEY_BASE64_HEADER` for binary keys). */
export const KEY_HEADER = 'ldp-key';
/** Header carrying the standard base64-encoded key when not header-safe UTF-8. */
export const KEY_BASE64_HEADER = 'ldp-key-base64';
/** Header carrying the KV mutation op (`put`, `delete`, `expire`, `evict`). */
export const OP_HEADER = 'ldp-op';
/** Header carrying the monotonic KV entry version (u64 base-10). */
export const VERSION_HEADER = 'ldp-version';
/** Header carrying the mutation timestamp (UTC RFC 3339 string, or legacy Unix seconds/microseconds). */
export const TIME_HEADER = 'ldp-time';

export type KvEventOp = 'put' | 'delete' | 'expire' | 'evict';

export interface KvEvent {
  kv: string;
  key: Uint8Array;
  keyText(): string;
  op: KvEventOp;
  version: bigint;
  /** UTC timestamp when the mutation occurred. */
  time: Date;
}

const kvEventEncoder = new TextEncoder();
const kvEventDecoder = new TextDecoder();

/** Parse the `ldp-*` KV event headers from a pub/sub or queue message (or raw headers). */
export function parseKvEvent(msg: { headers: Headers } | Headers): KvEvent | null {
  const headers = Array.isArray(msg) ? msg : msg.headers;
  const get = (name: string): string | undefined => {
    for (let i = headers.length - 1; i >= 0; i--) {
      if (headers[i]![0].toLowerCase() === name) return headers[i]![1];
    }
    return undefined;
  };
  const kv = get(KV_HEADER);
  const op = get(OP_HEADER);
  const versionRaw = get(VERSION_HEADER);
  const timeRaw = get(TIME_HEADER);
  if (kv === undefined || op === undefined || versionRaw === undefined || timeRaw === undefined) return null;
  if (op !== 'put' && op !== 'delete' && op !== 'expire' && op !== 'evict') return null;
  if (!/^\d+$/.test(versionRaw)) return null;
  const version = BigInt(versionRaw);
  const timeTrimmed = timeRaw.trim();
  if (timeTrimmed.length === 0) return null;
  let time: Date;
  if (/^-?\d+$/.test(timeTrimmed)) {
    time = parseTimestamp(timeTrimmed, false);
  } else {
    const ms = Date.parse(timeTrimmed);
    if (Number.isNaN(ms)) return null;
    time = new Date(ms);
  }
  let key: Uint8Array;
  const keyTextVal = get(KEY_HEADER);
  if (keyTextVal !== undefined) {
    key = kvEventEncoder.encode(keyTextVal);
  } else {
    const keyB64 = get(KEY_BASE64_HEADER);
    if (keyB64 === undefined) return null;
    const clean = keyB64.trim();
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 !== 0) return null;
    key = new Uint8Array(Buffer.from(clean, 'base64'));
  }
  return {
    kv,
    key,
    keyText: () => kvEventDecoder.decode(key),
    op,
    version,
    time,
  };
}

export const DLQ_QUEUE_HEADER = 'ldp-dlq-queue';
export const DLQ_CONSUMER_HEADER = 'ldp-dlq-consumer';
export const DLQ_SUBJECT_HEADER = 'ldp-dlq-subject';
export const DLQ_SEQ_HEADER = 'ldp-dlq-seq';
export const DLQ_DELIVERIES_HEADER = 'ldp-dlq-deliveries';
export const DLQ_MSG_ID_HEADER = 'ldp-dlq-msg-id';

export interface DeadLetterMeta {
  originQueue: string;
  consumer: string;
  subject: string;
  seq?: bigint;
  deliveries?: number;
  msgId?: string;
}

export function parseDeadLetterHeaders(msg: { headers: Headers } | Headers): DeadLetterMeta | null {
  const headers = Array.isArray(msg) ? msg : msg.headers;
  const get = (name: string): string | undefined => {
    for (let i = 0; i < headers.length; i++) {
      if (headers[i]![0].toLowerCase() === name) return headers[i]![1];
    }
    return undefined;
  };
  const originQueue = get(DLQ_QUEUE_HEADER);
  const consumer = get(DLQ_CONSUMER_HEADER);
  const subject = get(DLQ_SUBJECT_HEADER);
  if (originQueue === undefined && consumer === undefined && subject === undefined) return null;
  const seqRaw = get(DLQ_SEQ_HEADER);
  const deliveriesRaw = get(DLQ_DELIVERIES_HEADER);
  const msgId = get(DLQ_MSG_ID_HEADER);
  const out: DeadLetterMeta = {
    originQueue: originQueue ?? '',
    consumer: consumer ?? '',
    subject: subject ?? '',
  };
  if (seqRaw !== undefined && /^\d+$/.test(seqRaw)) out.seq = BigInt(seqRaw);
  if (deliveriesRaw !== undefined && /^\d+$/.test(deliveriesRaw)) out.deliveries = Number(deliveriesRaw);
  if (msgId !== undefined && msgId.length > 0) out.msgId = msgId;
  return out;
}

export const SEARCH_CHUNK_FINAL = 1;

/** Components in ROUTES. */
export const ROUTE_KV = 1;
export const ROUTE_QUEUE = 2;
export const ROUTE_LOCKS = 3;
export const ROUTE_DB = 4;
export const ROUTE_SEARCH = 5;

/** SQL request flag: query may be served by a read replica (stale read). */
export const SQL_FLAG_STALE = 2;
/** SQL request flag: a big-endian u64 minimum LSN follows the optional session. */
export const SQL_FLAG_MIN_LSN = 4;
/** SQL request flag: start a transaction (`BEGIN`) before executing `sql` and return its session. */
export const SQL_FLAG_BEGIN = 8;
/** SQL 2xx answer flag: a big-endian u64 copy LSN follows the optional session. */
export const SQL_ANSWER_FLAG_LSN = 2;

/** `SQL_CHUNK` sub-kinds (server -> client). */
export const SQL_CHUNK_RESULT_HEAD = 1;
export const SQL_CHUNK_ROWS = 2;
export const SQL_CHUNK_ROW_PART = 3;
export const SQL_CHUNK_END = 4;
export const SQL_CHUNK_ERR = 5;
/** `SQL_CHUNK_ROW_PART` flag bit 0: this piece finishes the split row. */
export const SQL_ROW_PART_FINAL = 1;

/** Key-value / queue / lock reply error codes. */
export const KV_NOT_FOUND = 1;
export const KV_PERMISSION = 2;
export const KV_CONFLICT = 3;
export const KV_UNAVAILABLE = 4;
export const KV_UNKNOWN = 5;
export const KV_INVALID = 6;
export const KV_FULL = 7;
export const KV_MOVED = 8;

export const LOCK_NOT_FOUND = KV_NOT_FOUND;
export const LOCK_PERMISSION = KV_PERMISSION;
export const LOCK_UNAVAILABLE = KV_UNAVAILABLE;
export const LOCK_UNKNOWN = KV_UNKNOWN;
export const LOCK_INVALID = KV_INVALID;
export const LOCK_FULL = KV_FULL;
export const LOCK_MOVED = KV_MOVED;

/** Wrong or revoked credentials, or no access to the namespace. */
export const ERR_AUTH = 1;
/** The connection's role does not allow the operation. Not fatal. */
export const ERR_PERMISSION = 2;
/** Invalid subject or pattern. Not fatal. */
export const ERR_SUBJECT = 3;
/**
 * Login refused before checking the credentials: too many failed logins from
 * this user or address. Not a verdict on the credentials: back off and retry.
 */
export const ERR_RATE_LIMITED = 8;
/** Client and server share no supported binary protocol version. */
export const ERR_VERSION = 9;

export type Role = 'read_only' | 'read_write' | 'admin';
const ROLES: Role[] = ['read_only', 'read_write', 'admin'];

export interface NodeAddr {
  name: string;
  /** Its client addresses (`host:port`), in order of preference: tried in turn. */
  addrs: string[];
  /** What the node runs: bits 1 key-values, 2 queues, 4 search, 8 db. */
  roles: number;
}

/**
 * Which node leads a key-value (1), queue (2), locks (3), database (4), or search group (5),
 * and which live nodes can serve stale reads or searches (`readers`).
 */
export interface Route {
  component: number;
  name: string;
  leader: string;
  readers: string[];
}

export type Auth = { token: string } | { user: string; password: string };

/** Message metadata: name/value pairs, in order; a name may repeat. */
export type Headers = Array<[name: string, value: string]>;
/** The header that names the payload's media type (MIME type). */
export const CONTENT_TYPE = 'content-type';

export interface KvEntry {
  version: bigint;
  /** UTC timestamp when this entry was written. */
  time: Date;
  headers: Headers;
  value: Uint8Array;
}

export interface KvBatchItem {
  kv: string;
  key: Uint8Array;
  headers?: Headers;
  /** `undefined` or `null` deletes the key. */
  value?: Uint8Array | null;
  expect?: bigint;
  ttl?: number;
}

export type KvOp =
  | { op: 'get'; key: Uint8Array; stale?: boolean }
  | { op: 'put'; key: Uint8Array; headers: Headers; value: Uint8Array; expect?: bigint; ttl?: number; sync?: boolean }
  | { op: 'delete'; key: Uint8Array; expect?: bigint; sync?: boolean }
  | { op: 'scan'; start: Uint8Array; end: Uint8Array; limit: number; stale?: boolean }
  | { op: 'batch'; items: KvBatchItem[]; sync?: boolean }
  | { op: 'incr'; key: Uint8Array; delta: bigint; ttl?: number; sync?: boolean };

export type KvReply =
  | { kind: 'error'; code: number; message: string }
  | { kind: 'value'; entry: KvEntry | null }
  | { kind: 'version'; version: bigint }
  | { kind: 'versions'; versions: bigint[] }
  | { kind: 'entries'; items: Array<{ key: Uint8Array; entry: KvEntry }>; more: boolean }
  | { kind: 'incr'; value: bigint; version: bigint };

export interface Delivered {
  seq: bigint;
  /** UTC timestamp when the message was stored. */
  time: Date;
  deliveries: number;
  subject: string;
  reply?: string;
  headers: Headers;
  payload: Uint8Array;
}

export interface PeekedMessage {
  seq: bigint;
  /** UTC timestamp when the message was stored. */
  time: Date;
  subject: string;
  reply?: string;
  msgId: string;
  headers: Headers;
  payload: Uint8Array;
}

export interface RequeueError {
  seq: bigint;
  error: string;
}

export type QueueOp =
  | { op: 'publish'; subject: string; reply?: string; msgId?: string; headers: Headers; payload: Uint8Array; sync?: boolean }
  | { op: 'fetch'; consumer: string; max: number; waitMs: number; fromNew?: boolean; filter?: string }
  | { op: 'ack'; consumer: string; seqs: bigint[]; sync?: boolean }
  | { op: 'nack'; consumer: string; seqs: bigint[]; delayMs: number }
  | { op: 'extend'; consumer: string; seqs: bigint[]; extendMs: number }
  | { op: 'peek'; after: bigint; before: bigint; limit: number; subjectFilter: string; newestFirst: boolean; includePayload: boolean }
  | { op: 'get'; seq: bigint }
  | { op: 'delete'; seqs: bigint[] }
  | { op: 'purge'; beforeSeq: bigint; subjectFilter: string; limit: number }
  | { op: 'requeue'; seqs: bigint[]; all: boolean; limit: number; subjectFilter: string; targetQueue: string; targetSubject: string; keep: boolean };

export type QueueReply =
  | { kind: 'error'; code: number; message: string }
  | { kind: 'stored'; queues: number; reached: number }
  | { kind: 'messages'; missed?: [from: bigint, to: bigint]; messages: Delivered[] }
  | { kind: 'ok' }
  | { kind: 'peeked'; first: bigint; last: bigint; total: bigint; bytes: bigint; more: boolean; messages: PeekedMessage[] }
  | { kind: 'message'; message?: PeekedMessage }
  | { kind: 'deleted'; deleted: bigint; freedBytes: bigint }
  | { kind: 'purged'; deleted: bigint; freedBytes: bigint; more: boolean }
  | { kind: 'requeued'; requeued: bigint; deleted: bigint; skipped: bigint; more: boolean; errors: RequeueError[] };

export type Frame =
  | {
      type: 'connected';
      version: number;
      features: bigint;
      cluster: string;
      node: string;
      role: Role;
      maxPayload: number;
      nodes: NodeAddr[];
      activeFormat: number;
    }
  | { type: 'msg'; sid: number; subject: string; reply?: string; headers: Headers; payload: Uint8Array }
  | { type: 'nodes'; nodes: NodeAddr[] }
  | { type: 'routes'; epoch: bigint; routes: Route[] }
  | { type: 'err'; code: number; message: string }
  | { type: 'kv'; id: number; reply: KvReply }
  | { type: 'queue'; id: number; reply: QueueReply }
  | { type: 'search'; id: number; body: Uint8Array }
  | { type: 'search_chunk'; id: number; flags: number; body: Uint8Array }
  | { type: 'admin'; id: number; status: number; body: Uint8Array }
  | { type: 'lock'; id: number; reply: LockReply }
  | { type: 'timer'; id: number; reply: TimerReply }
  | { type: 'sql'; id: number; status: number; body: Uint8Array }
  | { type: 'sql_chunk'; id: number; kind: number; body: Uint8Array }
  | { type: 'ping' }
  | { type: 'pong' };

export interface LockHolderInfo {
  token: bigint;
  write: boolean;
  owner: string;
  since: Date;
  leaseLeftMs: number;
  session: bigint;
}

export interface LockInfo {
  name: string;
  holders: LockHolderInfo[];
  waiting: number;
  maxWriters: number;
}

export type LockOp =
  | ({ op: 'acquire'; name: string; leaseMs: number; waitMs: number; owner: string; session?: bigint } & (
      | { write: false; maxWriters?: never }
      | { write: true; maxWriters: number }
    ))
  | { op: 'renew' | 'release'; name: string; token: bigint }
  | { op: 'openSession'; leaseMs: number; owner: string }
  | { op: 'renewSession' | 'closeSession'; id: bigint }
  | { op: 'list'; prefix: string };

export type TimerOp =
  | {
      op: 'delay';
      subject: string;
      reply: string;
      msgId: string;
      headers: Headers;
      payload: Uint8Array;
      delayMs: number;
      at: Date | null;
      sync: boolean;
    }
  | { op: 'cancel'; msgId: string };

export type TimerReply =
  | { kind: 'error'; code: number; message: string }
  | { kind: 'delayed'; at: Date; replaced: boolean }
  | { kind: 'cancelled'; found: boolean };

export type LockReply =
  | { kind: 'error'; code: number; message: string }
  | { kind: 'granted'; token: bigint; leaseMs: number }
  | { kind: 'busy' }
  | { kind: 'ok' }
  | { kind: 'session'; id: bigint; leaseMs: number }
  | { kind: 'list'; locks: LockInfo[] };

const utf8 = new TextEncoder();
const text = new TextDecoder('utf-8', { fatal: true });

class Writer {
  private buf: Uint8Array;
  private view: DataView;
  private at = 4;

  constructor(initialCapacity = 256) {
    this.buf = new Uint8Array(initialCapacity);
    this.view = new DataView(this.buf.buffer);
  }

  private ensure(extra: number) {
    const needed = this.at + extra;
    if (needed <= this.buf.length) return;
    let next = this.buf.length * 2;
    while (next < needed) next *= 2;
    const grown = new Uint8Array(next);
    grown.set(this.buf.subarray(0, this.at));
    this.buf = grown;
    this.view = new DataView(this.buf.buffer);
  }

  u8(v: number): this {
    this.ensure(1);
    this.buf[this.at++] = v;
    return this;
  }
  u16(v: number): this {
    this.ensure(2);
    this.view.setUint16(this.at, v);
    this.at += 2;
    return this;
  }
  u32(v: number): this {
    this.ensure(4);
    this.view.setUint32(this.at, v);
    this.at += 4;
    return this;
  }
  i32(v: number): this {
    this.ensure(4);
    this.view.setInt32(this.at, v);
    this.at += 4;
    return this;
  }
  /** Unsigned LEB128 u32 (1 byte for < 128, at most 5 bytes). */
  varuint(v: number): this {
    let n = v >>> 0;
    if (n < 0x80) {
      this.ensure(1);
      this.buf[this.at++] = n;
      return this;
    }
    this.ensure(5);
    while (n >= 0x80) {
      this.buf[this.at++] = (n & 0x7f) | 0x80;
      n >>>= 7;
    }
    this.buf[this.at++] = n;
    return this;
  }
  u64(v: bigint): this {
    this.ensure(8);
    this.view.setBigUint64(this.at, v);
    this.at += 8;
    return this;
  }
  str(s: string): this {
    this.ensure(2 + s.length * 3);
    const { written } = utf8.encodeInto(s, this.buf.subarray(this.at + 2));
    if (written > 0xffff) throw new RangeError('string too long for a frame');
    this.view.setUint16(this.at, written);
    this.at += 2 + written;
    return this;
  }
  headers(headers: Headers): this {
    this.u16(headers.length);
    for (const [name, value] of headers) this.str(name).str(value);
    return this;
  }
  i64(v: bigint): this {
    this.ensure(8);
    this.view.setBigInt64(this.at, v);
    this.at += 8;
    return this;
  }
  f64(v: number): this {
    this.ensure(8);
    this.view.setFloat64(this.at, v);
    this.at += 8;
    return this;
  }
  /** u32 length | bytes. */
  lbytes(bytes: Uint8Array): this {
    return this.u32(bytes.length).raw(bytes);
  }
  /** u32 length | UTF-8. */
  lstr(s: string): this {
    this.ensure(4 + s.length * 3);
    const { written } = utf8.encodeInto(s, this.buf.subarray(this.at + 4));
    this.view.setUint32(this.at, written);
    this.at += 4 + written;
    return this;
  }
  /** varuint length | bytes. */
  vbytes(bytes: Uint8Array): this {
    return this.varuint(bytes.length).raw(bytes);
  }
  /** varuint length | UTF-8. */
  vstr(s: string): this {
    if (s.length === 0) return this.u8(0);
    if (s.length <= 42) {
      this.ensure(1 + s.length * 3);
      const { written } = utf8.encodeInto(s, this.buf.subarray(this.at + 1));
      this.buf[this.at] = written;
      this.at += 1 + written;
      return this;
    }
    return this.vbytes(utf8.encode(s));
  }
  /** Room for a u32 length, filled in by `endLength`. */
  startLength(): number {
    this.ensure(4);
    this.at += 4;
    return this.at;
  }
  endLength(start: number): this {
    this.view.setUint32(start - 4, this.at - start);
    return this;
  }
  raw(bytes: Uint8Array): this {
    this.ensure(bytes.length);
    this.buf.set(bytes, this.at);
    this.at += bytes.length;
    return this;
  }
  /** The finished frame: its length, then everything written. */
  frame(): Uint8Array {
    this.view.setUint32(0, this.at - 4);
    return this.buf.subarray(0, this.at);
  }
}

const EMPTY = new Uint8Array(0);

export function encodeConnect(
  namespace: string,
  auth: Auth,
  clientName: string,
  minVersion = MIN_VERSION,
  maxVersion = VERSION,
  features = FEATURES,
): Uint8Array {
  const cap = 26 + namespace.length * 3 + clientName.length * 3 + ('token' in auth ? auth.token.length * 3 : auth.user.length * 3 + auth.password.length * 3);
  const w = new Writer(cap).u8(T_CONNECT).u16(minVersion).u16(maxVersion).u64(features).str(namespace);
  if ('token' in auth) w.u8(1).str(auth.token);
  else w.u8(2).str(auth.user).str(auth.password);
  return w.str(clientName).frame();
}

/** A PUB frame; `reply` (empty: none) is the subject receivers answer on. */
export function encodePub(subject: string, payload: Uint8Array, headers: Headers = [], reply = ''): Uint8Array {
  if (headers.length > 0xffff) throw new RangeError('too many headers');
  const cap = 11 + subject.length * 3 + reply.length * 3 + headers.length * 16 + payload.length;
  return new Writer(cap).u8(T_PUB).str(subject).str(reply).headers(headers).raw(payload).frame();
}

export function encodeSub(sid: number, pattern: string): Uint8Array {
  return new Writer(11 + pattern.length * 3).u8(T_SUB).u32(sid).str(pattern).frame();
}

/** A native binary SearchOp request (`T_SEARCH_REQ`). */
export function encodeSearch(id: number, body: Uint8Array): Uint8Array {
  return new Writer(9 + body.length).u8(T_SEARCH_REQ).u32(id).raw(body).frame();
}

/** A namespace resource management request (`/kvs`, `/queues`, `/databases`). */
export function encodeAdmin(id: number, method: string, path: string, body: Uint8Array): Uint8Array {
  return new Writer(17 + method.length * 3 + path.length * 3 + body.length)
    .u8(T_ADMIN_REQ)
    .u32(id)
    .str(method)
    .str(path)
    .u32(body.length)
    .raw(body)
    .frame();
}

/**
 * A SQL parameter. Safe integers and bigints go as int, other numbers as
 * float; strings are untyped (they take the type their place needs: a
 * date, a uuid, a decimal…); a `Date` goes as binary `V_TIMESTAMPTZ`; a
 * `Uint8Array` as bytes; arrays as binary `V_ARRAY` (coercing to SQL arrays
 * or json as needed); plain objects as json.
 */
export type SqlParam = null | undefined | boolean | number | bigint | string | Date | Uint8Array | unknown[] | { [key: string]: unknown };

/** A value in a row: int (a `bigint` beyond ±2^53), float, text (also decimals, dates `YYYY-MM-DD`, uuids, intervals), `Date` (timestamp/timestamptz), bytes, array, or parsed json. */
export type SqlValue = unknown;

export const V_NULL = 0;
export const V_FALSE = 1;
export const V_TRUE = 2;
export const V_INT = 3;
export const V_FLOAT = 4;
export const V_TEXT = 5;
export const V_BYTES = 6;
export const V_JSON = 7;
export const V_DATE = 8;
export const V_TIMESTAMP = 9;
export const V_TIMESTAMPTZ = 10;
export const V_ARRAY = 11;

const I64_MIN = -(2n ** 63n);
const I64_MAX = 2n ** 63n - 1n;
const MAX_ARRAY_DEPTH = 16;

const DATE_CACHE_SIZE = 4096;
const DATE_CACHE_MASK = DATE_CACHE_SIZE - 1;
let dateCacheKey: Int32Array | null = null;
let dateCacheVal: Array<string | undefined> | null = null;

function formatDateDays(days: number): string {
  if (dateCacheKey === null) {
    dateCacheKey = new Int32Array(DATE_CACHE_SIZE);
    dateCacheVal = new Array<string | undefined>(DATE_CACHE_SIZE);
  }
  const slot = days & DATE_CACHE_MASK;
  if (dateCacheKey[slot] === days) {
    const cached = dateCacheVal![slot];
    if (cached !== undefined) return cached;
  }

  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097; // [0, 146096]
  const yoe = ((doe - ((doe / 1460) | 0) + ((doe / 36524) | 0) - ((doe / 146096) | 0)) / 365) | 0; // [0, 399]
  let y = yoe + era * 400;
  const doy = doe - (365 * yoe + (yoe >> 2) - ((yoe / 100) | 0)); // [0, 365]
  const mp = ((5 * doy + 2) / 153) | 0; // [0, 11]
  const d = doy - (((153 * mp + 2) / 5) | 0) + 1; // [1, 31]
  const m = mp < 10 ? mp + 3 : mp - 9; // [1, 12]
  if (m <= 2) y += 1;

  let formatted: string;
  if (y >= 0 && y <= 9999) {
    formatted = String.fromCharCode(
      48 + ((y / 1000) | 0),
      48 + (((y / 100) | 0) % 10),
      48 + (((y / 10) | 0) % 10),
      48 + (y % 10),
      45,
      48 + ((m / 10) | 0),
      48 + (m % 10),
      45,
      48 + ((d / 10) | 0),
      48 + (d % 10),
    );
  } else {
    const ms = m < 10 ? `0${m}` : String(m);
    const ds = d < 10 ? `0${d}` : String(d);
    formatted = `${y}-${ms}-${ds}`;
  }

  dateCacheKey[slot] = days;
  dateCacheVal![slot] = formatted;
  return formatted;
}

function putParam(w: Writer, v: SqlParam, i: number, depth = 0) {
  if (v === null || v === undefined) w.u8(V_NULL);
  else if (typeof v === 'boolean') w.u8(v ? V_TRUE : V_FALSE);
  else if (typeof v === 'number') {
    if (Number.isSafeInteger(v)) w.u8(V_INT).i64(BigInt(v));
    else w.u8(V_FLOAT).f64(v);
  } else if (typeof v === 'bigint') {
    if (v < I64_MIN || v > I64_MAX) throw new RangeError(`parameter $${i + 1} does not fit in 64 bits`);
    w.u8(V_INT).i64(v);
  } else if (typeof v === 'string') w.u8(V_TEXT).vstr(v);
  else if (v instanceof Date) {
    const ms = v.getTime();
    if (!Number.isFinite(ms)) throw new RangeError(`parameter $${i + 1}: invalid Date`);
    w.u8(V_TIMESTAMPTZ).i64(BigInt(ms) * 1000n);
  } else if (v instanceof Uint8Array) w.u8(V_BYTES).vbytes(v);
  else if (Array.isArray(v)) {
    if (depth >= MAX_ARRAY_DEPTH) throw new RangeError(`parameter $${i + 1}: array nesting too deep`);
    w.u8(V_ARRAY).varuint(v.length);
    for (let k = 0; k < v.length; k++) putParam(w, v[k] as SqlParam, i, depth + 1);
  } else if (typeof v === 'object') w.u8(V_JSON).vstr(JSON.stringify(v));
  else throw new TypeError(`parameter $${i + 1}: a ${typeof v} cannot be sent`);
}

/** A SQL request: `sql` and its parameters on `database`, continuing `session`'s transaction if given. */
export function encodeSql(
  id: number,
  database: string,
  sql: string,
  params: readonly SqlParam[] = [],
  session?: string,
  stale = false,
  minLsn?: number | bigint,
  begin = false,
): Uint8Array {
  const hasMinLsn = minLsn !== undefined;
  const w = new Writer(40 + database.length * 3 + sql.length * 3 + params.length * 9).u8(T_SQL_REQ).u32(id).str(database);
  const body = w.startLength();
  const flags =
    (session ? 1 : 0) | (stale ? SQL_FLAG_STALE : 0) | (hasMinLsn ? SQL_FLAG_MIN_LSN : 0) | (begin ? SQL_FLAG_BEGIN : 0);
  w.u8(flags);
  if (session) w.lstr(session);
  if (hasMinLsn) w.u64(BigInt(minLsn));
  w.lstr(sql).u32(params.length);
  params.forEach((p, i) => putParam(w, p, i));
  return w.endLength(body).frame();
}

/** A key-value request, answered by a KV_RESP with the same id. */
export function encodeKv(id: number, kv: string, op: KvOp): Uint8Array {
  const w = new Writer(64 + kv.length * 3).u8(T_KV_REQ).u32(id).str(kv);
  const putBytes = (b: Uint8Array) => {
    if (b.length > 0xffff) throw new RangeError('key too long for a frame');
    w.u16(b.length).raw(b);
  };
  const putExpect = (expect?: bigint) => {
    if (expect === undefined) w.u8(0).u64(0n);
    else w.u8(1).u64(expect);
  };
  const putTtl = (ttl?: number) => {
    if (ttl === undefined) w.u8(0).u32(0);
    else w.u8(1).u32(ttl);
  };
  switch (op.op) {
    case 'get':
      w.u8(op.stale ? 7 : 1);
      putBytes(op.key);
      break;
    case 'put':
      w.u8(op.sync ? 2 | OP_SYNC : 2);
      putBytes(op.key);
      putExpect(op.expect);
      putTtl(op.ttl);
      w.headers(op.headers).lbytes(op.value);
      break;
    case 'delete':
      w.u8(op.sync ? 3 | OP_SYNC : 3);
      putBytes(op.key);
      putExpect(op.expect);
      break;
    case 'scan':
      w.u8(op.stale ? 8 : 5);
      putBytes(op.start);
      putBytes(op.end);
      w.u32(op.limit);
      break;
    case 'batch':
      w.u8(op.sync ? 6 | OP_SYNC : 6);
      if (op.items.length > 0xffff) throw new RangeError('too many batch items');
      w.u16(op.items.length);
      for (const item of op.items) {
        w.str(item.kv);
        putBytes(item.key);
        const isDelete = item.value === undefined || item.value === null;
        w.u8(isDelete ? 1 : 0);
        putExpect(item.expect);
        putTtl(item.ttl);
        w.headers(isDelete ? [] : (item.headers ?? []));
        w.lbytes(isDelete ? EMPTY : item.value!);
      }
      break;
    case 'incr':
      w.u8(op.sync ? 9 | OP_SYNC : 9);
      putBytes(op.key);
      w.i64(op.delta);
      putTtl(op.ttl);
      break;
  }
  return w.frame();
}

/** A queue request, answered by a Q_RESP with the same id. */
export function encodeQueue(id: number, queue: string, op: QueueOp): Uint8Array {
  const w = new Writer(64 + queue.length * 3).u8(T_Q_REQ).u32(id).str(queue);
  switch (op.op) {
    case 'publish':
      w.u8(op.sync ? 1 | OP_SYNC : 1);
      w.str(op.subject).str(op.reply ?? '').str(op.msgId ?? '').headers(op.headers).lbytes(op.payload);
      break;
    case 'fetch':
      w.u8(2).str(op.consumer).u16(op.max).u32(op.waitMs).u8(op.fromNew ? 1 : 0).str(op.filter ?? '');
      break;
    case 'ack':
      if (op.seqs.length > 0xffff) throw new RangeError('too many ack sequences');
      w.u8(op.sync ? 3 | OP_SYNC : 3).str(op.consumer).u16(op.seqs.length);
      for (const seq of op.seqs) w.u64(seq);
      break;
    case 'nack':
      if (op.seqs.length > 0xffff) throw new RangeError('too many nack sequences');
      w.u8(4).str(op.consumer).u32(op.delayMs >>> 0).u16(op.seqs.length);
      for (const seq of op.seqs) w.u64(seq);
      break;
    case 'extend':
      if (op.seqs.length > 0xffff) throw new RangeError('too many extend sequences');
      w.u8(5).str(op.consumer).u32(op.extendMs >>> 0).u16(op.seqs.length);
      for (const seq of op.seqs) w.u64(seq);
      break;
    case 'peek':
      w.u8(6)
        .u64(op.after)
        .u64(op.before)
        .u32(op.limit >>> 0)
        .str(op.subjectFilter)
        .u8(op.newestFirst ? 1 : 0)
        .u8(op.includePayload ? 1 : 0);
      break;
    case 'get':
      w.u8(7).u64(op.seq);
      break;
    case 'delete':
      if (op.seqs.length > 0xffff) throw new RangeError('too many delete sequences');
      w.u8(8).u16(op.seqs.length);
      for (const seq of op.seqs) w.u64(seq);
      break;
    case 'purge':
      w.u8(9).u64(op.beforeSeq).str(op.subjectFilter).u32(op.limit >>> 0);
      break;
    case 'requeue':
      if (op.seqs.length > 0xffff) throw new RangeError('too many requeue sequences');
      w.u8(10).u16(op.seqs.length);
      for (const seq of op.seqs) w.u64(seq);
      w.u8(op.all ? 1 : 0)
        .u32(op.limit >>> 0)
        .str(op.subjectFilter)
        .str(op.targetQueue)
        .str(op.targetSubject)
        .u8(op.keep ? 1 : 0);
      break;
  }
  return w.frame();
}

/** A canonical ldp SQL scalar type name (aliases are not accepted). */
export type SqlScalarType =
  | 'bool'
  | 'int'
  | 'float'
  | 'decimal'
  | 'text'
  | 'bytes'
  | 'uuid'
  | 'date'
  | 'time'
  | 'timestamp'
  | 'timestamptz'
  | 'interval'
  | 'json';

/**
 * A canonical ldp SQL type: a scalar, a `decimal(precision[, scale])`, or a
 * one-dimensional array such as `text[]` or `int[]`.
 */
export type SqlType =
  | SqlScalarType
  | `decimal(${number})`
  | `decimal(${number},${number})`
  | `${SqlScalarType}[]`;

export interface SqlColumn {
  name: string;
  /** `int`, `text`, `decimal(10,2)`, `timestamptz`, … */
  type: SqlType;
}

export interface SqlResult {
  columns: SqlColumn[];
  rows: SqlValue[][];
  /** The command tag: `select 3`, `insert 1`, … */
  tag: string;
  rowsAffected: number;
}

export type SqlAnswer =
  | { ok: true; status: number; session?: string; lsn?: number; results: SqlResult[] }
  | { ok: false; status: number; session?: string; code: string; message: string };

/** A SQL_RESP body, from its status. */
export function decodeSqlAnswer(status: number, body: Uint8Array): SqlAnswer {
  const r = new Reader(body);
  if (status < 200 || status >= 300) {
    const code = r.lstr();
    const message = r.lstr();
    const s = r.u8() & 1 ? r.lstr() : undefined;
    return s === undefined ? { ok: false, status, code, message } : { ok: false, status, session: s, code, message };
  }
  const flags = r.u8();
  const s = flags & 1 ? r.lstr() : undefined;
  const lsn = flags & SQL_ANSWER_FLAG_LSN ? Number(r.u64()) : undefined;
  const results: SqlResult[] = [];
  for (let n = r.count(17); n > 0; n--) {
    const tag = r.lstr();
    const rowsAffected = Number(r.u64());
    const columns: SqlColumn[] = [];
    for (let c = r.count(8); c > 0; c--) {
      columns.push({ name: r.lstr(), type: r.lstr() as SqlColumn['type'] });
    }
    const rows: SqlValue[][] = [];
    for (let k = r.count(columns.length); k > 0; k--) {
      const row: SqlValue[] = new Array(columns.length);
      for (let c = 0; c < columns.length; c++) row[c] = r.sqlValue();
      rows.push(row);
    }
    results.push({ columns, rows, tag, rowsAffected });
  }
  const out: { ok: true; status: number; session?: string; lsn?: number; results: SqlResult[] } = {
    ok: true,
    status,
    results,
  };
  if (s !== undefined) out.session = s;
  if (lsn !== undefined) out.lsn = lsn;
  return out;
}

/** One batch of rows yielded by a streaming SQL query (`sqlStream`). */
export interface SqlRowBatch {
  /** 0-based statement index in a multi-statement batch. */
  readonly resultIndex: number;
  readonly columns: SqlColumn[];
  readonly rows: SqlValue[][];
  /** The statement's command tag: `select 3`, `insert 1`, … */
  readonly tag: string;
  readonly rowsAffected: number;
}

/** Row-batch stream for a SQL query (`client.sqlStream`). */
export interface SqlStream extends AsyncIterable<SqlRowBatch> {
  /** Open transaction session id, populated once the stream finishes. */
  readonly session: string | undefined;
  /** Visible copy LSN, populated once the stream finishes. */
  readonly lsn: number | undefined;
  /** Cancel the stream early and ask the server to stop sending chunks. */
  cancel(): void;
}

/** Cancel an in-flight chunked SQL stream (`T_SQL_CANCEL`). */
export function encodeSqlCancel(id: number): Uint8Array {
  return new Writer(9).u8(T_SQL_CANCEL).u32(id).frame();
}

export type SqlChunkEvent =
  | { type: 'head'; resultIndex: number; tag: string; rowsAffected: number; columns: SqlColumn[] }
  | { type: 'rows'; resultIndex: number; rows: SqlValue[][] }
  | { type: 'done'; session?: string; lsn?: number }
  | { type: 'error'; status: number; code: string; message: string; session?: string };

/** Stateful decoder for `T_SQL_CHUNK` frames sharing one `req_id`. */
export class SqlChunkDecoder {
  private resultIndex = -1;
  private ncols = 0;
  private rowParts: Uint8Array[] | null = null;
  private rowPartsLen = 0;

  decode(kind: number, body: Uint8Array): SqlChunkEvent | null {
    const r = new Reader(body);
    switch (kind) {
      case SQL_CHUNK_RESULT_HEAD: {
        if (this.rowParts !== null) throw new Error('incomplete split SQL row before next result');
        const tag = r.lstr();
        const rowsAffected = Number(r.u64());
        const ncols = r.count(8);
        const columns: SqlColumn[] = new Array(ncols);
        for (let c = 0; c < ncols; c++) {
          columns[c] = { name: r.lstr(), type: r.lstr() as SqlColumn['type'] };
        }
        this.resultIndex += 1;
        this.ncols = ncols;
        return { type: 'head', resultIndex: this.resultIndex, tag, rowsAffected, columns };
      }
      case SQL_CHUNK_ROWS: {
        if (this.resultIndex < 0) throw new Error('SQL row chunk before result header');
        if (this.rowParts !== null) throw new Error('incomplete split SQL row before row batch');
        const ncols = this.ncols;
        const nrows = ncols === 0 ? r.u32() : r.count(ncols);
        if (ncols === 0 && nrows > 0) throw new Error('non-empty rows for 0-column result');
        if (nrows === 0) return null;
        const rows: SqlValue[][] = new Array(nrows);
        for (let k = 0; k < nrows; k++) {
          const row: SqlValue[] = new Array(ncols);
          for (let c = 0; c < ncols; c++) row[c] = r.sqlValue();
          rows[k] = row;
        }
        return { type: 'rows', resultIndex: this.resultIndex, rows };
      }
      case SQL_CHUNK_ROW_PART: {
        if (this.resultIndex < 0) throw new Error('SQL split row before result header');
        if (this.ncols === 0) throw new Error('SQL split row for 0-column result');
        const flags = r.u8();
        const part = r.lbytes();
        if (this.rowParts === null) {
          this.rowParts = [part];
          this.rowPartsLen = part.length;
        } else {
          this.rowParts.push(part);
          this.rowPartsLen += part.length;
        }
        if ((flags & SQL_ROW_PART_FINAL) === 0) return null;
        let merged: Uint8Array;
        if (this.rowParts.length === 1) {
          merged = this.rowParts[0]!;
        } else {
          merged = new Uint8Array(this.rowPartsLen);
          let off = 0;
          for (const p of this.rowParts) {
            merged.set(p, off);
            off += p.length;
          }
        }
        this.rowParts = null;
        this.rowPartsLen = 0;
        const rr = new Reader(merged);
        const row: SqlValue[] = new Array(this.ncols);
        for (let c = 0; c < this.ncols; c++) row[c] = rr.sqlValue();
        if (rr.remaining !== 0) throw new Error('trailing bytes in split SQL row');
        return { type: 'rows', resultIndex: this.resultIndex, rows: [row] };
      }
      case SQL_CHUNK_END: {
        if (this.rowParts !== null) throw new Error('incomplete split SQL row at end of stream');
        const flags = r.u8();
        const session = flags & 1 ? r.lstr() : undefined;
        const lsn = flags & SQL_ANSWER_FLAG_LSN ? Number(r.u64()) : undefined;
        const out: { type: 'done'; session?: string; lsn?: number } = { type: 'done' };
        if (session !== undefined) out.session = session;
        if (lsn !== undefined) out.lsn = lsn;
        return out;
      }
      case SQL_CHUNK_ERR: {
        const status = r.u16();
        const code = r.lstr();
        const message = r.lstr();
        const session = r.u8() & 1 ? r.lstr() : undefined;
        const out: { type: 'error'; status: number; code: string; message: string; session?: string } = {
          type: 'error',
          status,
          code,
          message,
        };
        if (session !== undefined) out.session = session;
        return out;
      }
      default:
        throw new Error(`unknown SQL chunk kind ${kind}`);
    }
  }
}

/** Reassembles `T_SQL_CHUNK` frames into a complete `SqlAnswer`. */
export class SqlAnswerBuilder {
  private readonly decoder = new SqlChunkDecoder();
  private readonly results: SqlResult[] = [];

  push(kind: number, body: Uint8Array): SqlAnswer | null {
    const ev = this.decoder.decode(kind, body);
    if (ev === null) return null;
    switch (ev.type) {
      case 'head':
        this.results.push({ columns: ev.columns, rows: [], tag: ev.tag, rowsAffected: ev.rowsAffected });
        return null;
      case 'rows': {
        const cur = this.results[this.results.length - 1];
        if (!cur) throw new Error('SQL rows without result header');
        for (let i = 0; i < ev.rows.length; i++) cur.rows.push(ev.rows[i]!);
        return null;
      }
      case 'done': {
        const out: { ok: true; status: number; session?: string; lsn?: number; results: SqlResult[] } = {
          ok: true,
          status: 200,
          results: this.results,
        };
        if (ev.session !== undefined) out.session = ev.session;
        if (ev.lsn !== undefined) out.lsn = ev.lsn;
        return out;
      }
      case 'error':
        return ev.session === undefined
          ? { ok: false, status: ev.status, code: ev.code, message: ev.message }
          : { ok: false, status: ev.status, session: ev.session, code: ev.code, message: ev.message };
    }
  }
}

export function encodeUnsub(sid: number): Uint8Array {
  return new Writer(9).u8(T_UNSUB).u32(sid).frame();
}

/** A lock request, answered by a LOCK_RESP with the same id. */
export function encodeLock(id: number, op: LockOp): Uint8Array {
  const extra =
    op.op === 'acquire'
      ? (op.name.length + op.owner.length) * 3 + 16
      : op.op === 'renew' || op.op === 'release'
        ? op.name.length * 3
        : op.op === 'openSession'
          ? op.owner.length * 3
          : op.op === 'list'
            ? op.prefix.length * 3
            : 0;
  const w = new Writer(32 + extra).u8(T_LOCK_REQ).u32(id);
  if (op.op === 'acquire') {
    w.u8(1).str(op.name).u8(op.write ? 2 : 1);
    if (op.write) w.u32(op.maxWriters);
    w.u32(op.leaseMs).u32(op.waitMs).str(op.owner).u64(op.session ?? 0n);
  } else if (op.op === 'renew' || op.op === 'release') {
    w.u8(op.op === 'renew' ? 2 : 3).str(op.name).u64(op.token);
  } else if (op.op === 'openSession') {
    w.u8(4).u32(op.leaseMs >>> 0).str(op.owner);
  } else if (op.op === 'renewSession') {
    w.u8(5).u64(op.id);
  } else if (op.op === 'closeSession') {
    w.u8(6).u64(op.id);
  } else if (op.op === 'list') {
    w.u8(7).str(op.prefix);
  }
  return w.frame();
}

/** A delayed-publish request, answered by a TIMER_RESP with the same id. */
export function encodeTimer(id: number, op: TimerOp, protoVersion = VERSION): Uint8Array {
  if (op.op === 'cancel') {
    return new Writer(12 + op.msgId.length * 3).u8(T_TIMER_REQ).u32(id).u8(2).str(op.msgId).frame();
  }
  if (op.headers.length > 0xffff) throw new RangeError('too many headers');
  const cap = 40 + (op.subject.length + op.reply.length + op.msgId.length) * 3 + op.headers.length * 16 + op.payload.length;
  let rawAt = 0n;
  if (op.at !== null) {
    const ms = Math.trunc(op.at.getTime());
    if (protoVersion >= VERSION_TIMESTAMPS_US) {
      const us = BigInt(ms) * 1000n;
      rawAt = us === 0n ? 1n : BigInt.asUintN(64, us);
    } else {
      rawAt = BigInt(Math.max(1, ms));
    }
  }
  return new Writer(cap)
    .u8(T_TIMER_REQ)
    .u32(id)
    .u8(op.sync ? 1 | OP_SYNC : 1)
    .str(op.subject)
    .str(op.reply)
    .str(op.msgId)
    .headers(op.headers)
    .lbytes(op.payload)
    .u64(BigInt(Math.max(0, Math.floor(op.delayMs))))
    .u64(rawAt)
    .frame();
}

export const PING = new Writer(5).u8(T_PING).frame();
export const PONG = new Writer(5).u8(T_PONG).frame();

/** Zero-alloc KV entry decoded from the wire: converts `_timeMs` into `Date` lazily on first `.time` access. */
export class DecodedKvEntry implements KvEntry {
  readonly version: bigint;
  /** @internal */
  readonly _timeMs: number;
  readonly headers: Headers;
  readonly value: Uint8Array;
  private _timeDate?: Date;

  constructor(version: bigint, timeMs: number, headers: Headers, value: Uint8Array) {
    this.version = version;
    this._timeMs = timeMs;
    this.headers = headers;
    this.value = value;
  }

  get time(): Date {
    return (this._timeDate ??= new Date(this._timeMs));
  }

  static {
    const desc = Object.getOwnPropertyDescriptor(DecodedKvEntry.prototype, 'time');
    if (desc) Object.defineProperty(DecodedKvEntry.prototype, 'time', { ...desc, enumerable: true });
  }
}

/** Zero-alloc delivered queue message decoded from the wire: converts `_timeMs` into `Date` lazily on first `.time` access. */
export class DecodedDelivered implements Delivered {
  readonly seq: bigint;
  /** @internal */
  readonly _timeMs: number;
  readonly deliveries: number;
  readonly subject: string;
  readonly reply?: string;
  readonly headers: Headers;
  readonly payload: Uint8Array;
  private _timeDate?: Date;

  constructor(
    seq: bigint,
    timeMs: number,
    deliveries: number,
    subject: string,
    reply: string | undefined,
    headers: Headers,
    payload: Uint8Array,
  ) {
    this.seq = seq;
    this._timeMs = timeMs;
    this.deliveries = deliveries;
    this.subject = subject;
    if (reply !== undefined) this.reply = reply;
    this.headers = headers;
    this.payload = payload;
  }

  get time(): Date {
    return (this._timeDate ??= new Date(this._timeMs));
  }

  static {
    const desc = Object.getOwnPropertyDescriptor(DecodedDelivered.prototype, 'time');
    if (desc) Object.defineProperty(DecodedDelivered.prototype, 'time', { ...desc, enumerable: true });
  }
}

class Reader {
  private view: DataView;
  private at = 0;

  constructor(private bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  get remaining(): number {
    return this.bytes.length - this.at;
  }
  private need(n: number) {
    if (this.at + n > this.bytes.length) throw new Error('truncated frame');
  }
  u8(): number {
    this.need(1);
    return this.view.getUint8(this.at++);
  }
  u16(): number {
    this.need(2);
    const v = this.view.getUint16(this.at);
    this.at += 2;
    return v;
  }
  u32(): number {
    this.need(4);
    const v = this.view.getUint32(this.at);
    this.at += 4;
    return v;
  }
  i32(): number {
    this.need(4);
    const v = this.view.getInt32(this.at);
    this.at += 4;
    return v;
  }
  varuint(): number {
    const first = this.u8();
    if (first < 0x80) return first;
    let val = first & 0x7f;
    let shift = 7;
    for (;;) {
      const byte = this.u8();
      if (shift === 28 && byte > 0x0f) throw new Error('varint overflow');
      val |= (byte & 0x7f) << shift;
      if (byte < 0x80) return val >>> 0;
      shift += 7;
    }
  }
  u64(): bigint {
    this.need(8);
    const v = this.view.getBigUint64(this.at);
    this.at += 8;
    return v;
  }
  str(): string {
    const n = this.u16();
    this.need(n);
    const s = text.decode(this.bytes.subarray(this.at, this.at + n));
    this.at += n;
    return s;
  }
  blob(): Uint8Array {
    const n = this.u32();
    this.need(n);
    const b = this.bytes.slice(this.at, this.at + n);
    this.at += n;
    return b;
  }
  i64(): bigint {
    this.need(8);
    const v = this.view.getBigInt64(this.at);
    this.at += 8;
    return v;
  }
  timestampDate(): Date {
    this.need(8);
    const hi = this.view.getInt32(this.at);
    const lo = this.view.getUint32(this.at + 4);
    this.at += 8;
    if (hi >= -2097151 && hi <= 2097151) {
      return new Date(Math.floor((hi * 4294967296 + lo) / 1000));
    }
    const us = (BigInt(hi) << 32n) | BigInt(lo);
    const ms = us >= 0n ? Number(us / 1000n) : Number((us - 999n) / 1000n);
    return new Date(ms);
  }
  timestampMs(protoVersion = VERSION, legacyIsMs = false): number {
    this.need(8);
    if (protoVersion >= VERSION_TIMESTAMPS_US) {
      const hi = this.view.getInt32(this.at);
      const lo = this.view.getUint32(this.at + 4);
      this.at += 8;
      if (hi >= -2097151 && hi <= 2097151) {
        return Math.floor((hi * 4294967296 + lo) / 1000);
      }
      const us = (BigInt(hi) << 32n) | BigInt(lo);
      return us >= 0n ? Number(us / 1000n) : Number((us - 999n) / 1000n);
    }
    const hi = this.view.getUint32(this.at);
    const lo = this.view.getUint32(this.at + 4);
    this.at += 8;
    if (hi <= 0x1fffff) {
      const raw = hi * 4294967296 + lo;
      if (raw >= 100_000_000_000_000) return Math.floor(raw / 1000);
      return legacyIsMs ? raw : raw * 1000;
    }
    const raw = (BigInt(hi) << 32n) | BigInt(lo);
    if (raw >= 100_000_000_000_000n) return Number(raw / 1000n);
    return Number(legacyIsMs ? raw : raw * 1000n);
  }
  timestampDateVersion(protoVersion = VERSION, legacyIsMs = false): Date {
    return new Date(this.timestampMs(protoVersion, legacyIsMs));
  }
  f64(): number {
    this.need(8);
    const v = this.view.getFloat64(this.at);
    this.at += 8;
    return v;
  }
  lbytes(): Uint8Array {
    const n = this.u32();
    this.need(n);
    // A plain copy (a Buffer's own slice would share its memory).
    const b = Uint8Array.prototype.slice.call(this.bytes, this.at, this.at + n);
    this.at += n;
    return b;
  }
  lstr(): string {
    const n = this.u32();
    this.need(n);
    const s = text.decode(this.bytes.subarray(this.at, this.at + n));
    this.at += n;
    return s;
  }
  vbytes(): Uint8Array {
    const n = this.varuint();
    this.need(n);
    const b = Uint8Array.prototype.slice.call(this.bytes, this.at, this.at + n);
    this.at += n;
    return b;
  }
  vstr(): string {
    const n = this.varuint();
    if (n === 0) return '';
    this.need(n);
    const s = text.decode(this.bytes.subarray(this.at, this.at + n));
    this.at += n;
    return s;
  }
  /** A count of items each at least `min` bytes: no more than the rest could hold. */
  count(min: number): number {
    const n = this.u32();
    if (n * Math.max(min, 1) > this.bytes.length - this.at) throw new Error('count larger than the frame');
    return n;
  }
  sqlValue(depth = 0): SqlValue {
    switch (this.u8()) {
      case V_NULL:
        return null;
      case V_FALSE:
        return false;
      case V_TRUE:
        return true;
      case V_INT: {
        const v = this.i64();
        return v >= -9007199254740991n && v <= 9007199254740991n ? Number(v) : v;
      }
      case V_FLOAT:
        return this.f64();
      case V_TEXT:
        return this.vstr();
      case V_BYTES:
        return this.vbytes();
      case V_JSON:
        return JSON.parse(this.vstr());
      case V_DATE:
        return formatDateDays(this.i32());
      case V_TIMESTAMP:
      case V_TIMESTAMPTZ:
        return this.timestampDate();
      case V_ARRAY: {
        if (depth >= MAX_ARRAY_DEPTH) throw new Error('array nesting too deep');
        const n = this.varuint();
        if (n > this.bytes.length - this.at) throw new Error('count larger than the frame');
        const arr: SqlValue[] = new Array(n);
        for (let i = 0; i < n; i++) arr[i] = this.sqlValue(depth + 1);
        return arr;
      }
      default:
        throw new Error('unknown SQL value kind');
    }
  }
  rest(): Uint8Array {
    // A copy: the caller keeps it after the read buffer is reused.
    return this.bytes.slice(this.at);
  }
  headers(): Headers {
    const headers: Headers = [];
    for (let n = this.u16(); n > 0; n--) headers.push([this.str(), this.str()]);
    return headers;
  }
  nodes(): NodeAddr[] {
    const nodes: NodeAddr[] = [];
    for (let n = this.u16(); n > 0; n--) {
      const name = this.str();
      const addrs: string[] = [];
      for (let k = this.u8(); k > 0; k--) addrs.push(this.str());
      nodes.push({ name, addrs, roles: this.u8() });
    }
    return nodes;
  }
  shortBytes(): Uint8Array {
    const n = this.u16();
    this.need(n);
    const b = Uint8Array.prototype.slice.call(this.bytes, this.at, this.at + n);
    this.at += n;
    return b;
  }
  kvEntry(protoVersion = VERSION): KvEntry {
    return new DecodedKvEntry(
      this.u64(),
      this.timestampMs(protoVersion, false),
      this.headers(),
      this.lbytes(),
    );
  }
}

/** Decode a frame the server sends, from its type and body. */
export function decode(frame: Uint8Array, protoVersion = VERSION): Frame {
  const r = new Reader(frame);
  const type = r.u8();
  switch (type) {
    case T_CONNECTED: {
      const version = r.u16();
      const features = r.u64();
      const cluster = r.str();
      const node = r.str();
      const role = ROLES[r.u8() - 1];
      if (!role) throw new Error('unknown role');
      const maxPayload = r.u32();
      const nodes = r.nodes();
      const activeFormat = r.remaining >= 4 ? r.u32() : 0;
      return { type: 'connected', version, features, cluster, node, role, maxPayload, nodes, activeFormat };
    }
    case T_MSG: {
      const sid = r.u32();
      const subject = r.str();
      const reply = r.str();
      const msg: Frame = { type: 'msg', sid, subject, headers: r.headers(), payload: r.rest() };
      if (reply) msg.reply = reply;
      return msg;
    }
    case T_NODES:
      return { type: 'nodes', nodes: r.nodes() };
    case T_ROUTES: {
      const epoch = r.u64();
      const routes: Route[] = [];
      for (let n = r.u16(); n > 0; n--) {
        const component = r.u8();
        const name = r.str();
        const leader = r.str();
        const readers: string[] = [];
        for (let k = r.u16(); k > 0; k--) readers.push(r.str());
        routes.push({ component, name, leader, readers });
      }
      return { type: 'routes', epoch, routes };
    }
    case T_ERR:
      return { type: 'err', code: r.u16(), message: r.str() };
    case T_KV_RESP: {
      const id = r.u32();
      const kind = r.u8();
      let reply: KvReply;
      if (kind === 0) {
        reply = { kind: 'error', code: r.u8(), message: r.str() };
      } else if (kind === 1) {
        reply = { kind: 'value', entry: r.u8() !== 0 ? r.kvEntry(protoVersion) : null };
      } else if (kind === 2) {
        reply = { kind: 'version', version: r.u64() };
      } else if (kind === 3) {
        const versions: bigint[] = [];
        for (let n = r.u16(); n > 0; n--) versions.push(r.u64());
        reply = { kind: 'versions', versions };
      } else if (kind === 5) {
        const more = r.u8() !== 0;
        const items: Array<{ key: Uint8Array; entry: KvEntry }> = [];
        for (let n = r.count(24); n > 0; n--) items.push({ key: r.shortBytes(), entry: r.kvEntry(protoVersion) });
        reply = { kind: 'entries', items, more };
      } else if (kind === 6) {
        reply = { kind: 'incr', value: r.i64(), version: r.u64() };
      } else {
        throw new Error('unknown kv reply');
      }
      return { type: 'kv', id, reply };
    }
    case T_Q_RESP: {
      const id = r.u32();
      const kind = r.u8();
      let reply: QueueReply;
      if (kind === 0) {
        reply = { kind: 'error', code: r.u8(), message: r.str() };
      } else if (kind === 1) {
        reply = { kind: 'stored', queues: r.u16(), reached: r.u32() };
      } else if (kind === 2) {
        const hasMissed = r.u8() !== 0;
        const from = r.u64();
        const to = r.u64();
        const messages: Delivered[] = [];
        for (let n = r.u16(); n > 0; n--) {
          const seq = r.u64();
          const timeMs = r.timestampMs(protoVersion, false);
          const deliveries = r.u32();
          const subject = r.str();
          const replyTo = r.str();
          const headers = r.headers();
          const payload = r.lbytes();
          messages.push(new DecodedDelivered(seq, timeMs, deliveries, subject, replyTo || undefined, headers, payload));
        }
        reply = hasMissed ? { kind: 'messages', missed: [from, to], messages } : { kind: 'messages', messages };
      } else if (kind === 3) {
        reply = { kind: 'ok' };
      } else if (kind === 4) {
        const first = r.u64();
        const last = r.u64();
        const total = r.u64();
        const bytes = r.u64();
        const more = r.u8() !== 0;
        const count = r.u16();
        const messages: PeekedMessage[] = [];
        for (let i = 0; i < count; i++) messages.push(readPeekedMsg(r, protoVersion));
        reply = { kind: 'peeked', first, last, total, bytes, more, messages };
      } else if (kind === 5) {
        const present = r.u8() !== 0;
        reply = { kind: 'message', message: present ? readPeekedMsg(r, protoVersion) : undefined };
      } else if (kind === 6) {
        reply = { kind: 'deleted', deleted: r.u64(), freedBytes: r.u64() };
      } else if (kind === 7) {
        reply = { kind: 'purged', deleted: r.u64(), freedBytes: r.u64(), more: r.u8() !== 0 };
      } else if (kind === 8) {
        const requeued = r.u64();
        const deleted = r.u64();
        const skipped = r.u64();
        const more = r.u8() !== 0;
        const count = r.u16();
        const errors: RequeueError[] = [];
        for (let i = 0; i < count; i++) errors.push({ seq: r.u64(), error: r.str() });
        reply = { kind: 'requeued', requeued, deleted, skipped, more, errors };
      } else {
        throw new Error('unknown queue reply');
      }
      return { type: 'queue', id, reply };
    }
    case T_SEARCH_RESP:
      return { type: 'search', id: r.u32(), body: r.rest() };
    case T_SEARCH_CHUNK:
      return { type: 'search_chunk', id: r.u32(), flags: r.u8(), body: r.rest() };
    case T_ADMIN_RESP:
      return { type: 'admin', id: r.u32(), status: r.u16(), body: r.blob() };
    case T_SQL_RESP:
      return { type: 'sql', id: r.u32(), status: r.u16(), body: r.blob() };
    case T_SQL_CHUNK:
      return { type: 'sql_chunk', id: r.u32(), kind: r.u8(), body: r.rest() };
    case T_LOCK_RESP: {
      const id = r.u32();
      const kind = r.u8();
      let reply: LockReply;
      if (kind === 0) reply = { kind: 'error', code: r.u8(), message: r.str() };
      else if (kind === 1) reply = { kind: 'granted', token: r.u64(), leaseMs: r.u32() };
      else if (kind === 2) reply = { kind: 'busy' };
      else if (kind === 3) reply = { kind: 'ok' };
      else if (kind === 4) reply = { kind: 'session', id: r.u64(), leaseMs: r.u32() };
      else if (kind === 5) {
        const count = r.u32();
        const locks: LockInfo[] = [];
        for (let i = 0; i < count; i++) {
          const name = r.str();
          const waiting = r.u32();
          const maxWriters = r.u32();
          const holderCount = r.u16();
          const holders: LockHolderInfo[] = [];
          for (let j = 0; j < holderCount; j++) {
            holders.push({
              token: r.u64(),
              write: r.u8() !== 0,
              owner: r.str(),
              since: r.timestampDateVersion(protoVersion, true),
              leaseLeftMs: Number(r.u64()),
              session: r.u64(),
            });
          }
          locks.push({ name, holders, waiting, maxWriters });
        }
        reply = { kind: 'list', locks };
      } else throw new Error('unknown lock reply');
      return { type: 'lock', id, reply };
    }
    case T_TIMER_RESP: {
      const id = r.u32();
      const kind = r.u8();
      let reply: TimerReply;
      if (kind === 0) reply = { kind: 'error', code: r.u8(), message: r.str() };
      else if (kind === 1) reply = { kind: 'delayed', at: r.timestampDateVersion(protoVersion, true), replaced: r.u8() !== 0 };
      else if (kind === 2) reply = { kind: 'cancelled', found: r.u8() !== 0 };
      else throw new Error('unknown timer reply');
      return { type: 'timer', id, reply };
    }
    case T_PING:
      return { type: 'ping' };
    case T_PONG:
      return { type: 'pong' };
    default:
      throw new Error(`unknown frame type 0x${type.toString(16)}`);
  }
}

function readPeekedMsg(r: Reader, protoVersion: number): PeekedMessage {
  const seq = r.u64();
  const time = r.timestampDateVersion(protoVersion, false);
  const subject = r.str();
  const replyTo = r.str();
  const msgId = r.str();
  const headers = r.headers();
  const payload = r.lbytes();
  const m: PeekedMessage = { seq, time, subject, msgId, headers, payload };
  if (replyTo) m.reply = replyTo;
  return m;
}

/** Reassembles frames from the chunks a socket delivers. */
export class FrameSplitter {
  private buf: Uint8Array = EMPTY;
  private start = 0;
  private end = 0;

  constructor(private maxFrame = 64 * 1024 * 1024) {}

  /** Add a chunk; returns the type-and-body of every frame now complete. */
  push(chunk: Uint8Array): Uint8Array[] {
    const frames: Uint8Array[] = [];
    if (this.start === this.end) {
      let pos = 0;
      while (chunk.length - pos >= 4) {
        const len = ((chunk[pos]! << 24) | (chunk[pos + 1]! << 16) | (chunk[pos + 2]! << 8) | chunk[pos + 3]!) >>> 0;
        if (len === 0 || len > this.maxFrame) throw new Error(`frame of ${len} bytes refused`);
        if (chunk.length - pos < 4 + len) break;
        frames.push(chunk.subarray(pos + 4, pos + 4 + len));
        pos += 4 + len;
      }
      const rem = chunk.length - pos;
      if (rem > 0) {
        if (this.buf.length - this.end < rem) {
          let cap = 4096;
          while (cap < rem) cap *= 2;
          this.buf = new Uint8Array(cap);
          this.start = 0;
          this.end = 0;
        }
        this.buf.set(chunk.subarray(pos), this.end);
        this.end += rem;
      }
      return frames;
    }

    const rem = this.end - this.start;
    const needed = rem + chunk.length;
    if (this.end + chunk.length <= this.buf.length) {
      // Append strictly past `end` so earlier emitted subarrays in `[0..end)` remain immutable.
      this.buf.set(chunk, this.end);
      this.end += chunk.length;
    } else {
      let cap = 4096;
      while (cap < needed) cap *= 2;
      const next = new Uint8Array(cap);
      next.set(this.buf.subarray(this.start, this.end), 0);
      next.set(chunk, rem);
      this.buf = next;
      this.start = 0;
      this.end = needed;
    }

    while (this.end - this.start >= 4) {
      const i = this.start;
      const len = ((this.buf[i]! << 24) | (this.buf[i + 1]! << 16) | (this.buf[i + 2]! << 8) | this.buf[i + 3]!) >>> 0;
      if (len === 0 || len > this.maxFrame) throw new Error(`frame of ${len} bytes refused`);
      if (this.end - i < 4 + len) break;
      frames.push(this.buf.subarray(i + 4, i + 4 + len));
      this.start = i + 4 + len;
    }

    // Drop large buffers once completely drained so idle connections release memory.
    if (this.start === this.end && this.buf.length > 64 * 1024) {
      this.buf = EMPTY;
      this.start = 0;
      this.end = 0;
    }
    return frames;
  }
}
