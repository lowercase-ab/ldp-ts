// clients/ts/src/bind.ts
class Bound {
  #parts;
  constructor(parts) {
    this.#parts = parts;
  }
  static is(v) {
    return typeof v === "object" && v !== null && #parts in v;
  }
  static parts(b) {
    return b.#parts;
  }
  get text() {
    return this.appendTo([]);
  }
  get params() {
    const params = [];
    this.appendTo(params);
    return params;
  }
  appendTo(params) {
    let out = "";
    for (const p of this.#parts)
      out += "text" in p ? p.text : `$${params.push(p.value)}`;
    return out;
  }
  toString() {
    throw new TypeError("a bind`…` fragment is not a string: pass it as is, or nest it in another bind`…`");
  }
}
function combine(op, items) {
  const parts = [];
  for (const item of items) {
    if (item === false || item === null || item === undefined)
      continue;
    if (!Bound.is(item))
      throw new TypeError(`bind.${op}() combines bind\`…\` fragments`);
    parts.push({ text: parts.length === 0 ? "((" : `) ${op} (` }, ...Bound.parts(item));
  }
  if (parts.length === 0)
    return;
  parts.push({ text: "))" });
  return new Bound(parts);
}
function bindTag(strings, ...values) {
  if (!Array.isArray(strings) || !Array.isArray(strings.raw)) {
    throw new TypeError("bind is a template tag: write bind`… ${value} …`, not bind(text)");
  }
  const parts = [];
  for (let i = 0;i < strings.length; i++) {
    const text = strings[i];
    if (text === undefined)
      throw new TypeError("bind: invalid escape sequence in the template");
    if (/\$\d/.test(text))
      throw new TypeError("bind: write ${value} where the value goes, not a numbered $1");
    if (text !== "")
      parts.push({ text });
    if (i === values.length)
      break;
    const value = values[i];
    if (Bound.is(value)) {
      parts.push(...Bound.parts(value));
      continue;
    }
    if (value === undefined)
      throw new TypeError(`bind: value ${i + 1} is undefined (use null for a null)`);
    if (text.endsWith("'") && strings[i + 1]?.startsWith("'")) {
      throw new TypeError(`bind: value ${i + 1} is inside quotes; write \${value} without them`);
    }
    parts.push({ value });
  }
  return new Bound(parts);
}
var bind = Object.assign(bindTag, {
  and: (...conditions) => combine("and", conditions),
  or: (...conditions) => {
    const out = combine("or", conditions);
    if (!out)
      throw new TypeError("bind.or() needs at least one condition");
    return out;
  },
  ident: (name) => {
    if (typeof name !== "string" || name === "" || name.includes("\x00"))
      throw new TypeError("bind.ident: not a name");
    return new Bound([{ text: `"${name.replaceAll('"', '""')}"` }]);
  }
});
function subject(strings, ...tokens) {
  if (!Array.isArray(strings) || !Array.isArray(strings.raw)) {
    throw new TypeError("subject is a template tag: write subject`… ${token} …`, not subject(text)");
  }
  let out = strings[0];
  for (let i = 0;i < tokens.length; i++)
    out += subjectToken(tokens[i]) + strings[i + 1];
  return out;
}
function subjectToken(value) {
  const s = typeof value === "number" || typeof value === "bigint" ? String(value) : value;
  if (typeof s !== "string" || !/^[^\x00-\x20\x7f.*>]+$/.test(s)) {
    throw new TypeError(`not one subject token: ${JSON.stringify(s)} (it is empty, or has '.', '*', '>' or whitespace)`);
  }
  return s;
}
function resolveSql(sql, params = []) {
  if (typeof sql === "string")
    return [sql, params];
  if (!Bound.is(sql))
    throw new TypeError("SQL must be a string or bind`…`");
  if (params.length > 0)
    throw new TypeError("bind`…` carries its own parameters: pass no others with it");
  return [sql.text, sql.params];
}
function resolveQuery(q) {
  let params;
  const changed = {};
  const text = (v, what) => {
    if (typeof v === "string")
      return v;
    if (!Bound.is(v))
      throw new TypeError(`${what} must be a string or bind\`…\``);
    changed.params = params ??= [...q.params ?? []];
    return v.appendTo(params);
  };
  if (q.where != null && typeof q.where !== "string")
    changed.where = text(q.where, "where");
  if (q.sort?.some((s) => typeof s !== "string"))
    changed.sort = q.sort.map((s) => text(s, "a sort key"));
  for (const key of ["include", "join", "link"]) {
    const list = q[key];
    const nested = (e) => typeof e === "object" && e.where != null && typeof e.where !== "string";
    if (list?.some(nested))
      changed[key] = list.map((e) => nested(e) ? { ...e, where: text(e.where, "where") } : e);
  }
  if (params)
    return { ...q, ...changed };
  return q;
}
// clients/ts/src/provision.ts
function provisionContainerNames(opts) {
  const namesOf = (v) => !v ? [] : Array.isArray(v) ? [...v] : Object.keys(v);
  const kvStores = [...new Set([...namesOf(opts.kvStores), ...namesOf(opts.kvs)])];
  return {
    databases: namesOf(opts.databases),
    catalogs: namesOf(opts.catalogs),
    kvStores,
    kvs: kvStores,
    queues: opts.queues ? Object.keys(opts.queues) : []
  };
}
function entriesOf(v) {
  if (!v)
    return [];
  if (Array.isArray(v))
    return v.map((name) => [name, undefined]);
  return Object.entries(v);
}
async function runProvision(client, opts) {
  const kvStores = [];
  const report = { databases: [], catalogs: [], kvStores, kvs: kvStores, queues: [] };
  for (const [name, spec] of entriesOf(opts.databases)) {
    const res = await client._ensureDatabase(name, spec);
    report.databases.push({ name, applied: res.applied, database: res.database });
  }
  for (const [name, spec] of entriesOf(opts.catalogs)) {
    const res = await client._ensureCatalog(name, spec);
    report.catalogs.push({ name, applied: res.applied, catalog: res.catalog });
  }
  for (const [name, spec] of [...entriesOf(opts.kvStores), ...entriesOf(opts.kvs)]) {
    const res = await client._ensureKv(name, spec);
    kvStores.push({ name, applied: res.applied, kvStore: res.kv, kv: res.kv });
  }
  for (const [name, spec] of Object.entries(opts.queues ?? {})) {
    const res = await client._ensureQueue(name, spec);
    report.queues.push({ name, applied: res.applied, queue: res.queue });
  }
  return report;
}

class NamespaceAdmin {
  client;
  constructor(client) {
    this.client = client;
  }
  get namespace() {
    return this.client.namespace;
  }
  provision(opts) {
    return runProvision(this.client, opts);
  }
  deleteDatabase(name) {
    return this.client._deleteDatabase(name);
  }
  deleteCatalog(name) {
    return this.client._deleteCatalog(name);
  }
  deleteKvStore(name) {
    return this.client._deleteKv(name);
  }
  deleteKv(name) {
    return this.deleteKvStore(name);
  }
  deleteQueue(name) {
    return this.client._deleteQueue(name);
  }
}
// clients/ts/src/proto.ts
var VERSION = 21;
var MIN_VERSION = 21;
function parseTimestamp(value) {
  if (value instanceof Date)
    return value;
  if (typeof value === "string") {
    const s = value.trim();
    if (s.length === 0)
      return new Date(0);
    if (/^-?\d+$/.test(s)) {
      const n = BigInt(s);
      const ms = n >= 0n ? n / 1000n : (n - 999n) / 1000n;
      return new Date(Number(ms));
    }
    const ms = Date.parse(s);
    return Number.isNaN(ms) ? new Date(0) : new Date(ms);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value))
      return new Date(0);
    return new Date(Math.floor(value / 1000));
  }
  if (typeof value === "bigint") {
    const ms = value >= 0n ? value / 1000n : (value - 999n) / 1000n;
    return new Date(Number(ms));
  }
  return new Date(0);
}
function parseOptTimestamp(value) {
  if (value === null || value === undefined || value === "" || value === 0 || value === 0n) {
    return null;
  }
  const d = parseTimestamp(value);
  return Number.isNaN(d.getTime()) ? null : d;
}
function toTimestampDate(input) {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime()))
      throw new RangeError("invalid timestamp");
    return input;
  }
  if (typeof input === "string") {
    const ms = Date.parse(input);
    if (Number.isNaN(ms))
      throw new RangeError(`invalid timestamp: ${input}`);
    return new Date(ms);
  }
  if (typeof input === "number") {
    if (!Number.isFinite(input))
      throw new RangeError(`invalid timestamp: ${input}`);
    return new Date(Math.trunc(input));
  }
  throw new RangeError("invalid timestamp");
}
function toUnixMicros(input) {
  if (typeof input === "string") {
    const ms = Date.parse(input);
    if (Number.isNaN(ms))
      throw new RangeError(`invalid timestamp: ${input}`);
    const m = /\.(\d+)(?:Z|[+-]\d{2}:?\d{2})?$/i.exec(input.trim());
    let subMsUs = 0;
    if (m && m[1] && m[1].length > 3) {
      subMsUs = Number(m[1].slice(3, 6).padEnd(3, "0"));
    }
    return BigInt(Math.floor(ms)) * 1000n + BigInt(subMsUs);
  }
  return BigInt(Math.trunc(toTimestampDate(input).getTime())) * 1000n;
}
function toRfc3339(input) {
  return toTimestampDate(input).toISOString();
}
var FEAT_SQL_BEGIN = 1n;
var FEATURES = FEAT_SQL_BEGIN;
var OP_SYNC = 128;
var INBOX_PREFIX = "_INBOX.";
var STATUS_HEADER = "ldp-status";
var STATUS_NO_RESPONDERS = "503";
function newInbox() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const random = crypto.getRandomValues(new Uint8Array(22));
  return INBOX_PREFIX + Array.from(random, (b) => chars[b % chars.length]).join("");
}
var T_CONNECT = 1;
var T_PUB = 2;
var T_SUB = 3;
var T_UNSUB = 4;
var T_PING = 5;
var T_PONG = 6;
var T_CONNECTED = 16;
var T_MSG = 17;
var T_NODES = 18;
var T_ERR = 19;
var T_ROUTES = 20;
var T_KV_REQ = 32;
var T_KV_RESP = 33;
var T_Q_REQ = 34;
var T_Q_RESP = 35;
var T_SEARCH_REQ = 36;
var T_SEARCH_RESP = 37;
var T_LOCK_REQ = 38;
var T_LOCK_RESP = 39;
var T_SQL_REQ = 40;
var T_SQL_RESP = 41;
var T_SQL_CHUNK = 42;
var T_SQL_CANCEL = 43;
var T_ADMIN_REQ = 44;
var T_ADMIN_RESP = 45;
var T_SEARCH_CHUNK = 46;
var T_TIMER_REQ = 47;
var T_TIMER_RESP = 48;
var MAX_DELAY_MS = 30 * 24 * 3600 * 1000;
var TICK_HEADER = "ldp-tick";
var SCHEDULE_HEADER = "ldp-schedule";
var KV_HEADER = "ldp-kv";
var KEY_HEADER = "ldp-key";
var KEY_BASE64_HEADER = "ldp-key-base64";
var OP_HEADER = "ldp-op";
var VERSION_HEADER = "ldp-version";
var TIME_HEADER = "ldp-time";
var kvEventEncoder = new TextEncoder;
var kvEventDecoder = new TextDecoder;
function parseKvEvent(msg) {
  const headers = Array.isArray(msg) ? msg : msg.headers;
  const get = (name) => {
    for (let i = headers.length - 1;i >= 0; i--) {
      if (headers[i][0].toLowerCase() === name)
        return headers[i][1];
    }
    return;
  };
  const kv = get(KV_HEADER);
  const op = get(OP_HEADER);
  const versionRaw = get(VERSION_HEADER);
  const timeRaw = get(TIME_HEADER);
  if (kv === undefined || op === undefined || versionRaw === undefined || timeRaw === undefined)
    return null;
  if (op !== "put" && op !== "delete" && op !== "expire" && op !== "evict")
    return null;
  if (!/^\d+$/.test(versionRaw))
    return null;
  const version = BigInt(versionRaw);
  const timeTrimmed = timeRaw.trim();
  if (timeTrimmed.length === 0)
    return null;
  let time;
  if (/^-?\d+$/.test(timeTrimmed)) {
    time = parseTimestamp(timeTrimmed);
  } else {
    const ms = Date.parse(timeTrimmed);
    if (Number.isNaN(ms))
      return null;
    time = new Date(ms);
  }
  let key;
  const keyTextVal = get(KEY_HEADER);
  if (keyTextVal !== undefined) {
    key = kvEventEncoder.encode(keyTextVal);
  } else {
    const keyB64 = get(KEY_BASE64_HEADER);
    if (keyB64 === undefined)
      return null;
    const clean = keyB64.trim();
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 !== 0)
      return null;
    key = new Uint8Array(Buffer.from(clean, "base64"));
  }
  return {
    kvStore: kv,
    kv,
    key,
    keyText: () => kvEventDecoder.decode(key),
    op,
    version,
    time
  };
}
var DLQ_QUEUE_HEADER = "ldp-dlq-queue";
var DLQ_CONSUMER_HEADER = "ldp-dlq-consumer";
var DLQ_SUBJECT_HEADER = "ldp-dlq-subject";
var DLQ_SEQ_HEADER = "ldp-dlq-seq";
var DLQ_DELIVERIES_HEADER = "ldp-dlq-deliveries";
var DLQ_MSG_ID_HEADER = "ldp-dlq-msg-id";
function parseDeadLetterHeaders(msg) {
  const headers = Array.isArray(msg) ? msg : msg.headers;
  const get = (name) => {
    for (let i = 0;i < headers.length; i++) {
      if (headers[i][0].toLowerCase() === name)
        return headers[i][1];
    }
    return;
  };
  const originQueue = get(DLQ_QUEUE_HEADER);
  const consumer = get(DLQ_CONSUMER_HEADER);
  const subject = get(DLQ_SUBJECT_HEADER);
  if (originQueue === undefined && consumer === undefined && subject === undefined)
    return null;
  const seqRaw = get(DLQ_SEQ_HEADER);
  const deliveriesRaw = get(DLQ_DELIVERIES_HEADER);
  const msgId = get(DLQ_MSG_ID_HEADER);
  const out = {
    originQueue: originQueue ?? "",
    consumer: consumer ?? "",
    subject: subject ?? ""
  };
  if (seqRaw !== undefined && /^\d+$/.test(seqRaw))
    out.seq = BigInt(seqRaw);
  if (deliveriesRaw !== undefined && /^\d+$/.test(deliveriesRaw))
    out.deliveries = Number(deliveriesRaw);
  if (msgId !== undefined && msgId.length > 0)
    out.msgId = msgId;
  return out;
}
var SEARCH_CHUNK_FINAL = 1;
var ROUTE_KV = 1;
var ROUTE_QUEUE = 2;
var ROUTE_LOCKS = 3;
var ROUTE_DB = 4;
var ROUTE_SEARCH = 5;
var SQL_FLAG_STALE = 2;
var SQL_FLAG_MIN_LSN = 4;
var SQL_FLAG_BEGIN = 8;
var SQL_ANSWER_FLAG_LSN = 2;
var SQL_CHUNK_RESULT_HEAD = 1;
var SQL_CHUNK_ROWS = 2;
var SQL_CHUNK_ROW_PART = 3;
var SQL_CHUNK_END = 4;
var SQL_CHUNK_ERR = 5;
var SQL_ROW_PART_FINAL = 1;
var KV_NOT_FOUND = 1;
var KV_PERMISSION = 2;
var KV_CONFLICT = 3;
var KV_UNAVAILABLE = 4;
var KV_UNKNOWN = 5;
var KV_INVALID = 6;
var KV_FULL = 7;
var KV_MOVED = 8;
var LOCK_NOT_FOUND = KV_NOT_FOUND;
var LOCK_UNAVAILABLE = KV_UNAVAILABLE;
var LOCK_MOVED = KV_MOVED;
var ERR_AUTH = 1;
var ERR_PERMISSION = 2;
var ERR_SUBJECT = 3;
var ERR_RATE_LIMITED = 8;
var ERR_VERSION = 9;
var ROLES = ["read_only", "read_write", "admin"];
var CONTENT_TYPE = "content-type";
var utf8 = new TextEncoder;
var text = new TextDecoder("utf-8", { fatal: true });

class Writer {
  buf;
  view;
  at = 4;
  constructor(initialCapacity = 256) {
    this.buf = new Uint8Array(initialCapacity);
    this.view = new DataView(this.buf.buffer);
  }
  ensure(extra) {
    const needed = this.at + extra;
    if (needed <= this.buf.length)
      return;
    let next = this.buf.length * 2;
    while (next < needed)
      next *= 2;
    const grown = new Uint8Array(next);
    grown.set(this.buf.subarray(0, this.at));
    this.buf = grown;
    this.view = new DataView(this.buf.buffer);
  }
  u8(v) {
    this.ensure(1);
    this.buf[this.at++] = v;
    return this;
  }
  u16(v) {
    this.ensure(2);
    this.view.setUint16(this.at, v);
    this.at += 2;
    return this;
  }
  u32(v) {
    this.ensure(4);
    this.view.setUint32(this.at, v);
    this.at += 4;
    return this;
  }
  i32(v) {
    this.ensure(4);
    this.view.setInt32(this.at, v);
    this.at += 4;
    return this;
  }
  varuint(v) {
    let n = v >>> 0;
    if (n < 128) {
      this.ensure(1);
      this.buf[this.at++] = n;
      return this;
    }
    this.ensure(5);
    while (n >= 128) {
      this.buf[this.at++] = n & 127 | 128;
      n >>>= 7;
    }
    this.buf[this.at++] = n;
    return this;
  }
  u64(v) {
    this.ensure(8);
    this.view.setBigUint64(this.at, v);
    this.at += 8;
    return this;
  }
  str(s) {
    this.ensure(2 + s.length * 3);
    const { written } = utf8.encodeInto(s, this.buf.subarray(this.at + 2));
    if (written > 65535)
      throw new RangeError("string too long for a frame");
    this.view.setUint16(this.at, written);
    this.at += 2 + written;
    return this;
  }
  headers(headers) {
    this.u16(headers.length);
    for (const [name, value] of headers)
      this.str(name).str(value);
    return this;
  }
  i64(v) {
    this.ensure(8);
    this.view.setBigInt64(this.at, v);
    this.at += 8;
    return this;
  }
  f64(v) {
    this.ensure(8);
    this.view.setFloat64(this.at, v);
    this.at += 8;
    return this;
  }
  lbytes(bytes) {
    return this.u32(bytes.length).raw(bytes);
  }
  lstr(s) {
    this.ensure(4 + s.length * 3);
    const { written } = utf8.encodeInto(s, this.buf.subarray(this.at + 4));
    this.view.setUint32(this.at, written);
    this.at += 4 + written;
    return this;
  }
  vbytes(bytes) {
    return this.varuint(bytes.length).raw(bytes);
  }
  vstr(s) {
    if (s.length === 0)
      return this.u8(0);
    if (s.length <= 42) {
      this.ensure(1 + s.length * 3);
      const { written } = utf8.encodeInto(s, this.buf.subarray(this.at + 1));
      this.buf[this.at] = written;
      this.at += 1 + written;
      return this;
    }
    return this.vbytes(utf8.encode(s));
  }
  startLength() {
    this.ensure(4);
    this.at += 4;
    return this.at;
  }
  endLength(start) {
    this.view.setUint32(start - 4, this.at - start);
    return this;
  }
  raw(bytes) {
    this.ensure(bytes.length);
    this.buf.set(bytes, this.at);
    this.at += bytes.length;
    return this;
  }
  frame() {
    this.view.setUint32(0, this.at - 4);
    return this.buf.subarray(0, this.at);
  }
}
var EMPTY = new Uint8Array(0);
function encodeConnect(namespace, auth, clientName, minVersion = MIN_VERSION, maxVersion = VERSION, features = FEATURES) {
  const cap = 26 + namespace.length * 3 + clientName.length * 3 + ("token" in auth ? auth.token.length * 3 : auth.user.length * 3 + auth.password.length * 3);
  const w = new Writer(cap).u8(T_CONNECT).u16(minVersion).u16(maxVersion).u64(features).str(namespace);
  if ("token" in auth)
    w.u8(1).str(auth.token);
  else
    w.u8(2).str(auth.user).str(auth.password);
  return w.str(clientName).frame();
}
function encodePub(subject, payload, headers = [], reply = "") {
  if (headers.length > 65535)
    throw new RangeError("too many headers");
  const cap = 11 + subject.length * 3 + reply.length * 3 + headers.length * 16 + payload.length;
  return new Writer(cap).u8(T_PUB).str(subject).str(reply).headers(headers).raw(payload).frame();
}
function encodeSub(sid, pattern) {
  return new Writer(11 + pattern.length * 3).u8(T_SUB).u32(sid).str(pattern).frame();
}
function encodeSearch(id, body) {
  return new Writer(9 + body.length).u8(T_SEARCH_REQ).u32(id).raw(body).frame();
}
function encodeAdmin(id, method, path, body) {
  return new Writer(17 + method.length * 3 + path.length * 3 + body.length).u8(T_ADMIN_REQ).u32(id).str(method).str(path).u32(body.length).raw(body).frame();
}
var V_NULL = 0;
var V_FALSE = 1;
var V_TRUE = 2;
var V_INT = 3;
var V_FLOAT = 4;
var V_TEXT = 5;
var V_BYTES = 6;
var V_JSON = 7;
var V_DATE = 8;
var V_TIMESTAMP = 9;
var V_TIMESTAMPTZ = 10;
var V_ARRAY = 11;
var I64_MIN = -(2n ** 63n);
var I64_MAX = 2n ** 63n - 1n;
var MAX_ARRAY_DEPTH = 16;
var DATE_CACHE_SIZE = 4096;
var DATE_CACHE_MASK = DATE_CACHE_SIZE - 1;
var dateCacheKey = null;
var dateCacheVal = null;
function formatDateDays(days) {
  if (dateCacheKey === null) {
    dateCacheKey = new Int32Array(DATE_CACHE_SIZE);
    dateCacheVal = new Array(DATE_CACHE_SIZE);
  }
  const slot = days & DATE_CACHE_MASK;
  if (dateCacheKey[slot] === days) {
    const cached = dateCacheVal[slot];
    if (cached !== undefined)
      return cached;
  }
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = (doe - (doe / 1460 | 0) + (doe / 36524 | 0) - (doe / 146096 | 0)) / 365 | 0;
  let y = yoe + era * 400;
  const doy = doe - (365 * yoe + (yoe >> 2) - (yoe / 100 | 0));
  const mp = (5 * doy + 2) / 153 | 0;
  const d = doy - ((153 * mp + 2) / 5 | 0) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  if (m <= 2)
    y += 1;
  let formatted;
  if (y >= 0 && y <= 9999) {
    formatted = String.fromCharCode(48 + (y / 1000 | 0), 48 + (y / 100 | 0) % 10, 48 + (y / 10 | 0) % 10, 48 + y % 10, 45, 48 + (m / 10 | 0), 48 + m % 10, 45, 48 + (d / 10 | 0), 48 + d % 10);
  } else {
    const ms = m < 10 ? `0${m}` : String(m);
    const ds = d < 10 ? `0${d}` : String(d);
    formatted = `${y}-${ms}-${ds}`;
  }
  dateCacheKey[slot] = days;
  dateCacheVal[slot] = formatted;
  return formatted;
}
function putParam(w, v, i, depth = 0) {
  if (v === null || v === undefined)
    w.u8(V_NULL);
  else if (typeof v === "boolean")
    w.u8(v ? V_TRUE : V_FALSE);
  else if (typeof v === "number") {
    if (Number.isSafeInteger(v))
      w.u8(V_INT).i64(BigInt(v));
    else
      w.u8(V_FLOAT).f64(v);
  } else if (typeof v === "bigint") {
    if (v < I64_MIN || v > I64_MAX)
      throw new RangeError(`parameter $${i + 1} does not fit in 64 bits`);
    w.u8(V_INT).i64(v);
  } else if (typeof v === "string")
    w.u8(V_TEXT).vstr(v);
  else if (v instanceof Date) {
    const ms = v.getTime();
    if (!Number.isFinite(ms))
      throw new RangeError(`parameter $${i + 1}: invalid Date`);
    w.u8(V_TIMESTAMPTZ).i64(BigInt(ms) * 1000n);
  } else if (v instanceof Uint8Array)
    w.u8(V_BYTES).vbytes(v);
  else if (Array.isArray(v)) {
    if (depth >= MAX_ARRAY_DEPTH)
      throw new RangeError(`parameter $${i + 1}: array nesting too deep`);
    w.u8(V_ARRAY).varuint(v.length);
    for (let k = 0;k < v.length; k++)
      putParam(w, v[k], i, depth + 1);
  } else if (typeof v === "object")
    w.u8(V_JSON).vstr(JSON.stringify(v));
  else
    throw new TypeError(`parameter $${i + 1}: a ${typeof v} cannot be sent`);
}
function encodeSql(id, database, sql, params = [], session, stale = false, minLsn, begin = false) {
  const hasMinLsn = minLsn !== undefined;
  const w = new Writer(40 + database.length * 3 + sql.length * 3 + params.length * 9).u8(T_SQL_REQ).u32(id).str(database);
  const body = w.startLength();
  const flags = (session ? 1 : 0) | (stale ? SQL_FLAG_STALE : 0) | (hasMinLsn ? SQL_FLAG_MIN_LSN : 0) | (begin ? SQL_FLAG_BEGIN : 0);
  w.u8(flags);
  if (session)
    w.lstr(session);
  if (hasMinLsn)
    w.u64(BigInt(minLsn));
  w.lstr(sql).u32(params.length);
  params.forEach((p, i) => putParam(w, p, i));
  return w.endLength(body).frame();
}
function encodeKv(id, kv, op) {
  const w = new Writer(64 + kv.length * 3).u8(T_KV_REQ).u32(id).str(kv);
  const putBytes = (b) => {
    if (b.length > 65535)
      throw new RangeError("key too long for a frame");
    w.u16(b.length).raw(b);
  };
  const putExpect = (expect) => {
    if (expect === undefined)
      w.u8(0).u64(0n);
    else
      w.u8(1).u64(expect);
  };
  const putTtl = (ttl) => {
    if (ttl === undefined)
      w.u8(0).u32(0);
    else
      w.u8(1).u32(ttl);
  };
  switch (op.op) {
    case "get":
      w.u8(op.stale ? 7 : 1);
      putBytes(op.key);
      break;
    case "put":
      w.u8(op.sync ? 2 | OP_SYNC : 2);
      putBytes(op.key);
      putExpect(op.expect);
      putTtl(op.ttl);
      w.headers(op.headers).lbytes(op.value);
      break;
    case "delete":
      w.u8(op.sync ? 3 | OP_SYNC : 3);
      putBytes(op.key);
      putExpect(op.expect);
      break;
    case "scan":
      w.u8(op.stale ? 8 : 5);
      putBytes(op.start);
      putBytes(op.end);
      w.u32(op.limit);
      break;
    case "batch":
      w.u8(op.sync ? 6 | OP_SYNC : 6);
      if (op.items.length > 65535)
        throw new RangeError("too many batch items");
      w.u16(op.items.length);
      for (const item of op.items) {
        w.str(item.kv);
        putBytes(item.key);
        const isDelete = item.value === undefined || item.value === null;
        w.u8(isDelete ? 1 : 0);
        putExpect(item.expect);
        putTtl(item.ttl);
        w.headers(isDelete ? [] : item.headers ?? []);
        w.lbytes(isDelete ? EMPTY : item.value);
      }
      break;
    case "incr":
      w.u8(op.sync ? 9 | OP_SYNC : 9);
      putBytes(op.key);
      w.i64(op.delta);
      putTtl(op.ttl);
      break;
  }
  return w.frame();
}
function encodeQueue(id, queue, op) {
  const w = new Writer(64 + queue.length * 3).u8(T_Q_REQ).u32(id).str(queue);
  switch (op.op) {
    case "publish":
      w.u8(op.sync ? 1 | OP_SYNC : 1);
      w.str(op.subject).str(op.reply ?? "").str(op.msgId ?? "").headers(op.headers).lbytes(op.payload);
      break;
    case "fetch":
      w.u8(2).str(op.consumer).u16(op.max).u32(op.waitMs).u8(op.fromNew ? 1 : 0).str(op.filter ?? "");
      break;
    case "ack":
      if (op.seqs.length > 65535)
        throw new RangeError("too many ack sequences");
      w.u8(op.sync ? 3 | OP_SYNC : 3).str(op.consumer).u16(op.seqs.length);
      for (const seq of op.seqs)
        w.u64(seq);
      break;
    case "nack":
      if (op.seqs.length > 65535)
        throw new RangeError("too many nack sequences");
      w.u8(4).str(op.consumer).u32(op.delayMs >>> 0).u16(op.seqs.length);
      for (const seq of op.seqs)
        w.u64(seq);
      break;
    case "extend":
      if (op.seqs.length > 65535)
        throw new RangeError("too many extend sequences");
      w.u8(5).str(op.consumer).u32(op.extendMs >>> 0).u16(op.seqs.length);
      for (const seq of op.seqs)
        w.u64(seq);
      break;
    case "peek":
      w.u8(6).u64(op.after).u64(op.before).u32(op.limit >>> 0).str(op.subjectFilter).u8(op.newestFirst ? 1 : 0).u8(op.includePayload ? 1 : 0);
      break;
    case "get":
      w.u8(7).u64(op.seq);
      break;
    case "delete":
      if (op.seqs.length > 65535)
        throw new RangeError("too many delete sequences");
      w.u8(8).u16(op.seqs.length);
      for (const seq of op.seqs)
        w.u64(seq);
      break;
    case "purge":
      w.u8(9).u64(op.beforeSeq).str(op.subjectFilter).u32(op.limit >>> 0);
      break;
    case "requeue":
      if (op.seqs.length > 65535)
        throw new RangeError("too many requeue sequences");
      w.u8(10).u16(op.seqs.length);
      for (const seq of op.seqs)
        w.u64(seq);
      w.u8(op.all ? 1 : 0).u32(op.limit >>> 0).str(op.subjectFilter).str(op.targetQueue).str(op.targetSubject).u8(op.keep ? 1 : 0);
      break;
  }
  return w.frame();
}
function decodeSqlAnswer(status, body) {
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
  const results = [];
  for (let n = r.count(17);n > 0; n--) {
    const tag = r.lstr();
    const rowsAffected = Number(r.u64());
    const columns = [];
    for (let c = r.count(8);c > 0; c--) {
      columns.push({ name: r.lstr(), type: r.lstr() });
    }
    const rows = [];
    for (let k = r.count(columns.length);k > 0; k--) {
      const row = new Array(columns.length);
      for (let c = 0;c < columns.length; c++)
        row[c] = r.sqlValue();
      rows.push(row);
    }
    results.push({ columns, rows, tag, rowsAffected });
  }
  const out = {
    ok: true,
    status,
    results
  };
  if (s !== undefined)
    out.session = s;
  if (lsn !== undefined)
    out.lsn = lsn;
  return out;
}
function encodeSqlCancel(id) {
  return new Writer(9).u8(T_SQL_CANCEL).u32(id).frame();
}

class SqlChunkDecoder {
  resultIndex = -1;
  ncols = 0;
  rowParts = null;
  rowPartsLen = 0;
  decode(kind, body) {
    const r = new Reader(body);
    switch (kind) {
      case SQL_CHUNK_RESULT_HEAD: {
        if (this.rowParts !== null)
          throw new Error("incomplete split SQL row before next result");
        const tag = r.lstr();
        const rowsAffected = Number(r.u64());
        const ncols = r.count(8);
        const columns = new Array(ncols);
        for (let c = 0;c < ncols; c++) {
          columns[c] = { name: r.lstr(), type: r.lstr() };
        }
        this.resultIndex += 1;
        this.ncols = ncols;
        return { type: "head", resultIndex: this.resultIndex, tag, rowsAffected, columns };
      }
      case SQL_CHUNK_ROWS: {
        if (this.resultIndex < 0)
          throw new Error("SQL row chunk before result header");
        if (this.rowParts !== null)
          throw new Error("incomplete split SQL row before row batch");
        const ncols = this.ncols;
        const nrows = ncols === 0 ? r.u32() : r.count(ncols);
        if (ncols === 0 && nrows > 0)
          throw new Error("non-empty rows for 0-column result");
        if (nrows === 0)
          return null;
        const rows = new Array(nrows);
        for (let k = 0;k < nrows; k++) {
          const row = new Array(ncols);
          for (let c = 0;c < ncols; c++)
            row[c] = r.sqlValue();
          rows[k] = row;
        }
        return { type: "rows", resultIndex: this.resultIndex, rows };
      }
      case SQL_CHUNK_ROW_PART: {
        if (this.resultIndex < 0)
          throw new Error("SQL split row before result header");
        if (this.ncols === 0)
          throw new Error("SQL split row for 0-column result");
        const flags = r.u8();
        const part = r.lbytes();
        if (this.rowParts === null) {
          this.rowParts = [part];
          this.rowPartsLen = part.length;
        } else {
          this.rowParts.push(part);
          this.rowPartsLen += part.length;
        }
        if ((flags & SQL_ROW_PART_FINAL) === 0)
          return null;
        let merged;
        if (this.rowParts.length === 1) {
          merged = this.rowParts[0];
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
        const row = new Array(this.ncols);
        for (let c = 0;c < this.ncols; c++)
          row[c] = rr.sqlValue();
        if (rr.remaining !== 0)
          throw new Error("trailing bytes in split SQL row");
        return { type: "rows", resultIndex: this.resultIndex, rows: [row] };
      }
      case SQL_CHUNK_END: {
        if (this.rowParts !== null)
          throw new Error("incomplete split SQL row at end of stream");
        const flags = r.u8();
        const session = flags & 1 ? r.lstr() : undefined;
        const lsn = flags & SQL_ANSWER_FLAG_LSN ? Number(r.u64()) : undefined;
        const out = { type: "done" };
        if (session !== undefined)
          out.session = session;
        if (lsn !== undefined)
          out.lsn = lsn;
        return out;
      }
      case SQL_CHUNK_ERR: {
        const status = r.u16();
        const code = r.lstr();
        const message = r.lstr();
        const session = r.u8() & 1 ? r.lstr() : undefined;
        const out = {
          type: "error",
          status,
          code,
          message
        };
        if (session !== undefined)
          out.session = session;
        return out;
      }
      default:
        throw new Error(`unknown SQL chunk kind ${kind}`);
    }
  }
}

class SqlAnswerBuilder {
  decoder = new SqlChunkDecoder;
  results = [];
  push(kind, body) {
    const ev = this.decoder.decode(kind, body);
    if (ev === null)
      return null;
    switch (ev.type) {
      case "head":
        this.results.push({ columns: ev.columns, rows: [], tag: ev.tag, rowsAffected: ev.rowsAffected });
        return null;
      case "rows": {
        const cur = this.results[this.results.length - 1];
        if (!cur)
          throw new Error("SQL rows without result header");
        for (let i = 0;i < ev.rows.length; i++)
          cur.rows.push(ev.rows[i]);
        return null;
      }
      case "done": {
        const out = {
          ok: true,
          status: 200,
          results: this.results
        };
        if (ev.session !== undefined)
          out.session = ev.session;
        if (ev.lsn !== undefined)
          out.lsn = ev.lsn;
        return out;
      }
      case "error":
        return ev.session === undefined ? { ok: false, status: ev.status, code: ev.code, message: ev.message } : { ok: false, status: ev.status, session: ev.session, code: ev.code, message: ev.message };
    }
  }
}
function encodeUnsub(sid) {
  return new Writer(9).u8(T_UNSUB).u32(sid).frame();
}
function encodeLock(id, op) {
  const extra = op.op === "acquire" ? (op.name.length + op.owner.length) * 3 + 16 : op.op === "renew" || op.op === "release" ? op.name.length * 3 : op.op === "openSession" ? op.owner.length * 3 : op.op === "list" ? op.prefix.length * 3 : 0;
  const w = new Writer(32 + extra).u8(T_LOCK_REQ).u32(id);
  if (op.op === "acquire") {
    w.u8(1).str(op.name).u8(op.write ? 2 : 1);
    if (op.write)
      w.u32(op.maxWriters);
    w.u32(op.leaseMs).u32(op.waitMs).str(op.owner).u64(op.session ?? 0n);
  } else if (op.op === "renew" || op.op === "release") {
    w.u8(op.op === "renew" ? 2 : 3).str(op.name).u64(op.token);
  } else if (op.op === "openSession") {
    w.u8(4).u32(op.leaseMs >>> 0).str(op.owner);
  } else if (op.op === "renewSession") {
    w.u8(5).u64(op.id);
  } else if (op.op === "closeSession") {
    w.u8(6).u64(op.id);
  } else if (op.op === "list") {
    w.u8(7).str(op.prefix);
  }
  return w.frame();
}
function encodeTimer(id, op) {
  if (op.op === "cancel") {
    return new Writer(12 + op.msgId.length * 3).u8(T_TIMER_REQ).u32(id).u8(2).str(op.msgId).frame();
  }
  if (op.headers.length > 65535)
    throw new RangeError("too many headers");
  const cap = 40 + (op.subject.length + op.reply.length + op.msgId.length) * 3 + op.headers.length * 16 + op.payload.length;
  let rawAt = 0n;
  if (op.at !== null) {
    const us = BigInt(Math.trunc(op.at.getTime())) * 1000n;
    rawAt = us === 0n ? 1n : BigInt.asUintN(64, us);
  }
  return new Writer(cap).u8(T_TIMER_REQ).u32(id).u8(op.sync ? 1 | OP_SYNC : 1).str(op.subject).str(op.reply).str(op.msgId).headers(op.headers).lbytes(op.payload).u64(BigInt(Math.max(0, Math.floor(op.delayMs)))).u64(rawAt).frame();
}
var PING = new Writer(5).u8(T_PING).frame();
var PONG = new Writer(5).u8(T_PONG).frame();

class DecodedKvEntry {
  version;
  _timeMs;
  headers;
  value;
  _timeDate;
  constructor(version, timeMs, headers, value) {
    this.version = version;
    this._timeMs = timeMs;
    this.headers = headers;
    this.value = value;
  }
  get time() {
    return this._timeDate ??= new Date(this._timeMs);
  }
  static {
    const desc = Object.getOwnPropertyDescriptor(DecodedKvEntry.prototype, "time");
    if (desc)
      Object.defineProperty(DecodedKvEntry.prototype, "time", { ...desc, enumerable: true });
  }
}

class DecodedDelivered {
  seq;
  _timeMs;
  deliveries;
  subject;
  reply;
  headers;
  payload;
  _timeDate;
  constructor(seq, timeMs, deliveries, subject, reply, headers, payload) {
    this.seq = seq;
    this._timeMs = timeMs;
    this.deliveries = deliveries;
    this.subject = subject;
    if (reply !== undefined)
      this.reply = reply;
    this.headers = headers;
    this.payload = payload;
  }
  get time() {
    return this._timeDate ??= new Date(this._timeMs);
  }
  static {
    const desc = Object.getOwnPropertyDescriptor(DecodedDelivered.prototype, "time");
    if (desc)
      Object.defineProperty(DecodedDelivered.prototype, "time", { ...desc, enumerable: true });
  }
}

class Reader {
  bytes;
  view;
  at = 0;
  constructor(bytes) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  get remaining() {
    return this.bytes.length - this.at;
  }
  need(n) {
    if (this.at + n > this.bytes.length)
      throw new Error("truncated frame");
  }
  u8() {
    this.need(1);
    return this.view.getUint8(this.at++);
  }
  u16() {
    this.need(2);
    const v = this.view.getUint16(this.at);
    this.at += 2;
    return v;
  }
  u32() {
    this.need(4);
    const v = this.view.getUint32(this.at);
    this.at += 4;
    return v;
  }
  i32() {
    this.need(4);
    const v = this.view.getInt32(this.at);
    this.at += 4;
    return v;
  }
  varuint() {
    const first = this.u8();
    if (first < 128)
      return first;
    let val = first & 127;
    let shift = 7;
    for (;; ) {
      const byte = this.u8();
      if (shift === 28 && byte > 15)
        throw new Error("varint overflow");
      val |= (byte & 127) << shift;
      if (byte < 128)
        return val >>> 0;
      shift += 7;
    }
  }
  u64() {
    this.need(8);
    const v = this.view.getBigUint64(this.at);
    this.at += 8;
    return v;
  }
  str() {
    const n = this.u16();
    this.need(n);
    const s = text.decode(this.bytes.subarray(this.at, this.at + n));
    this.at += n;
    return s;
  }
  blob() {
    const n = this.u32();
    this.need(n);
    const b = this.bytes.slice(this.at, this.at + n);
    this.at += n;
    return b;
  }
  i64() {
    this.need(8);
    const v = this.view.getBigInt64(this.at);
    this.at += 8;
    return v;
  }
  timestampDate() {
    this.need(8);
    const hi = this.view.getInt32(this.at);
    const lo = this.view.getUint32(this.at + 4);
    this.at += 8;
    if (hi >= -2097151 && hi <= 2097151) {
      return new Date(Math.floor((hi * 4294967296 + lo) / 1000));
    }
    const us = BigInt(hi) << 32n | BigInt(lo);
    const ms = us >= 0n ? Number(us / 1000n) : Number((us - 999n) / 1000n);
    return new Date(ms);
  }
  timestampMs() {
    this.need(8);
    const hi = this.view.getInt32(this.at);
    const lo = this.view.getUint32(this.at + 4);
    this.at += 8;
    if (hi >= -2097151 && hi <= 2097151) {
      return Math.floor((hi * 4294967296 + lo) / 1000);
    }
    const us = BigInt(hi) << 32n | BigInt(lo);
    return us >= 0n ? Number(us / 1000n) : Number((us - 999n) / 1000n);
  }
  f64() {
    this.need(8);
    const v = this.view.getFloat64(this.at);
    this.at += 8;
    return v;
  }
  lbytes() {
    const n = this.u32();
    this.need(n);
    const b = Uint8Array.prototype.slice.call(this.bytes, this.at, this.at + n);
    this.at += n;
    return b;
  }
  lstr() {
    const n = this.u32();
    this.need(n);
    const s = text.decode(this.bytes.subarray(this.at, this.at + n));
    this.at += n;
    return s;
  }
  vbytes() {
    const n = this.varuint();
    this.need(n);
    const b = Uint8Array.prototype.slice.call(this.bytes, this.at, this.at + n);
    this.at += n;
    return b;
  }
  vstr() {
    const n = this.varuint();
    if (n === 0)
      return "";
    this.need(n);
    const s = text.decode(this.bytes.subarray(this.at, this.at + n));
    this.at += n;
    return s;
  }
  count(min) {
    const n = this.u32();
    if (n * Math.max(min, 1) > this.bytes.length - this.at)
      throw new Error("count larger than the frame");
    return n;
  }
  sqlValue(depth = 0) {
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
        if (depth >= MAX_ARRAY_DEPTH)
          throw new Error("array nesting too deep");
        const n = this.varuint();
        if (n > this.bytes.length - this.at)
          throw new Error("count larger than the frame");
        const arr = new Array(n);
        for (let i = 0;i < n; i++)
          arr[i] = this.sqlValue(depth + 1);
        return arr;
      }
      default:
        throw new Error("unknown SQL value kind");
    }
  }
  rest() {
    return this.bytes.slice(this.at);
  }
  headers() {
    const headers = [];
    for (let n = this.u16();n > 0; n--)
      headers.push([this.str(), this.str()]);
    return headers;
  }
  nodes() {
    const nodes = [];
    for (let n = this.u16();n > 0; n--) {
      const name = this.str();
      const addrs = [];
      for (let k = this.u8();k > 0; k--)
        addrs.push(this.str());
      nodes.push({ name, addrs, roles: this.u8() });
    }
    return nodes;
  }
  shortBytes() {
    const n = this.u16();
    this.need(n);
    const b = Uint8Array.prototype.slice.call(this.bytes, this.at, this.at + n);
    this.at += n;
    return b;
  }
  kvEntry() {
    return new DecodedKvEntry(this.u64(), this.timestampMs(), this.headers(), this.lbytes());
  }
}
function decode(frame) {
  const r = new Reader(frame);
  const type = r.u8();
  switch (type) {
    case T_CONNECTED: {
      const version = r.u16();
      const features = r.u64();
      const cluster = r.str();
      const node = r.str();
      const role = ROLES[r.u8() - 1];
      if (!role)
        throw new Error("unknown role");
      const maxPayload = r.u32();
      const nodes = r.nodes();
      const activeFormat = r.remaining >= 4 ? r.u32() : 0;
      return { type: "connected", version, features, cluster, node, role, maxPayload, nodes, activeFormat };
    }
    case T_MSG: {
      const sid = r.u32();
      const subject = r.str();
      const reply = r.str();
      const msg = { type: "msg", sid, subject, headers: r.headers(), payload: r.rest() };
      if (reply)
        msg.reply = reply;
      return msg;
    }
    case T_NODES:
      return { type: "nodes", nodes: r.nodes() };
    case T_ROUTES: {
      const epoch = r.u64();
      const routes = [];
      for (let n = r.u16();n > 0; n--) {
        const component = r.u8();
        const name = r.str();
        const leader = r.str();
        const readers = [];
        for (let k = r.u16();k > 0; k--)
          readers.push(r.str());
        routes.push({ component, name, leader, readers });
      }
      return { type: "routes", epoch, routes };
    }
    case T_ERR:
      return { type: "err", code: r.u16(), message: r.str() };
    case T_KV_RESP: {
      const id = r.u32();
      const kind = r.u8();
      let reply;
      if (kind === 0) {
        reply = { kind: "error", code: r.u8(), message: r.str() };
      } else if (kind === 1) {
        reply = { kind: "value", entry: r.u8() !== 0 ? r.kvEntry() : null };
      } else if (kind === 2) {
        reply = { kind: "version", version: r.u64() };
      } else if (kind === 3) {
        const versions = [];
        for (let n = r.u16();n > 0; n--)
          versions.push(r.u64());
        reply = { kind: "versions", versions };
      } else if (kind === 5) {
        const more = r.u8() !== 0;
        const items = [];
        for (let n = r.count(24);n > 0; n--)
          items.push({ key: r.shortBytes(), entry: r.kvEntry() });
        reply = { kind: "entries", items, more };
      } else if (kind === 6) {
        reply = { kind: "incr", value: r.i64(), version: r.u64() };
      } else {
        throw new Error("unknown kv reply");
      }
      return { type: "kv", id, reply };
    }
    case T_Q_RESP: {
      const id = r.u32();
      const kind = r.u8();
      let reply;
      if (kind === 0) {
        reply = { kind: "error", code: r.u8(), message: r.str() };
      } else if (kind === 1) {
        reply = { kind: "stored", queues: r.u16(), reached: r.u32() };
      } else if (kind === 2) {
        const hasMissed = r.u8() !== 0;
        const from = r.u64();
        const to = r.u64();
        const messages = [];
        for (let n = r.u16();n > 0; n--) {
          const seq = r.u64();
          const timeMs = r.timestampMs();
          const deliveries = r.u32();
          const subject = r.str();
          const replyTo = r.str();
          const headers = r.headers();
          const payload = r.lbytes();
          messages.push(new DecodedDelivered(seq, timeMs, deliveries, subject, replyTo || undefined, headers, payload));
        }
        reply = hasMissed ? { kind: "messages", missed: [from, to], messages } : { kind: "messages", messages };
      } else if (kind === 3) {
        reply = { kind: "ok" };
      } else if (kind === 4) {
        const first = r.u64();
        const last = r.u64();
        const total = r.u64();
        const bytes = r.u64();
        const more = r.u8() !== 0;
        const count = r.u16();
        const messages = [];
        for (let i = 0;i < count; i++)
          messages.push(readPeekedMsg(r));
        reply = { kind: "peeked", first, last, total, bytes, more, messages };
      } else if (kind === 5) {
        const present = r.u8() !== 0;
        reply = { kind: "message", message: present ? readPeekedMsg(r) : undefined };
      } else if (kind === 6) {
        reply = { kind: "deleted", deleted: r.u64(), freedBytes: r.u64() };
      } else if (kind === 7) {
        reply = { kind: "purged", deleted: r.u64(), freedBytes: r.u64(), more: r.u8() !== 0 };
      } else if (kind === 8) {
        const requeued = r.u64();
        const deleted = r.u64();
        const skipped = r.u64();
        const more = r.u8() !== 0;
        const count = r.u16();
        const errors = [];
        for (let i = 0;i < count; i++)
          errors.push({ seq: r.u64(), error: r.str() });
        reply = { kind: "requeued", requeued, deleted, skipped, more, errors };
      } else {
        throw new Error("unknown queue reply");
      }
      return { type: "queue", id, reply };
    }
    case T_SEARCH_RESP:
      return { type: "search", id: r.u32(), body: r.rest() };
    case T_SEARCH_CHUNK:
      return { type: "search_chunk", id: r.u32(), flags: r.u8(), body: r.rest() };
    case T_ADMIN_RESP:
      return { type: "admin", id: r.u32(), status: r.u16(), body: r.blob() };
    case T_SQL_RESP:
      return { type: "sql", id: r.u32(), status: r.u16(), body: r.blob() };
    case T_SQL_CHUNK:
      return { type: "sql_chunk", id: r.u32(), kind: r.u8(), body: r.rest() };
    case T_LOCK_RESP: {
      const id = r.u32();
      const kind = r.u8();
      let reply;
      if (kind === 0)
        reply = { kind: "error", code: r.u8(), message: r.str() };
      else if (kind === 1)
        reply = { kind: "granted", token: r.u64(), leaseMs: r.u32() };
      else if (kind === 2)
        reply = { kind: "busy" };
      else if (kind === 3)
        reply = { kind: "ok" };
      else if (kind === 4)
        reply = { kind: "session", id: r.u64(), leaseMs: r.u32() };
      else if (kind === 5) {
        const count = r.u32();
        const locks = [];
        for (let i = 0;i < count; i++) {
          const name = r.str();
          const waiting = r.u32();
          const maxWriters = r.u32();
          const holderCount = r.u16();
          const holders = [];
          for (let j = 0;j < holderCount; j++) {
            holders.push({
              token: r.u64(),
              write: r.u8() !== 0,
              owner: r.str(),
              since: r.timestampDate(),
              leaseLeftMs: Number(r.u64()),
              session: r.u64()
            });
          }
          locks.push({ name, holders, waiting, maxWriters });
        }
        reply = { kind: "list", locks };
      } else
        throw new Error("unknown lock reply");
      return { type: "lock", id, reply };
    }
    case T_TIMER_RESP: {
      const id = r.u32();
      const kind = r.u8();
      let reply;
      if (kind === 0)
        reply = { kind: "error", code: r.u8(), message: r.str() };
      else if (kind === 1)
        reply = { kind: "delayed", at: r.timestampDate(), replaced: r.u8() !== 0 };
      else if (kind === 2)
        reply = { kind: "cancelled", found: r.u8() !== 0 };
      else
        throw new Error("unknown timer reply");
      return { type: "timer", id, reply };
    }
    case T_PING:
      return { type: "ping" };
    case T_PONG:
      return { type: "pong" };
    default:
      throw new Error(`unknown frame type 0x${type.toString(16)}`);
  }
}
function readPeekedMsg(r) {
  const seq = r.u64();
  const time = r.timestampDate();
  const subject = r.str();
  const replyTo = r.str();
  const msgId = r.str();
  const headers = r.headers();
  const payload = r.lbytes();
  const m = { seq, time, subject, msgId, headers, payload };
  if (replyTo)
    m.reply = replyTo;
  return m;
}

class FrameSplitter {
  maxFrame;
  buf = EMPTY;
  start = 0;
  end = 0;
  constructor(maxFrame = 64 * 1024 * 1024) {
    this.maxFrame = maxFrame;
  }
  push(chunk) {
    const frames = [];
    if (this.start === this.end) {
      let pos = 0;
      while (chunk.length - pos >= 4) {
        const len = (chunk[pos] << 24 | chunk[pos + 1] << 16 | chunk[pos + 2] << 8 | chunk[pos + 3]) >>> 0;
        if (len === 0 || len > this.maxFrame)
          throw new Error(`frame of ${len} bytes refused`);
        if (chunk.length - pos < 4 + len)
          break;
        frames.push(chunk.subarray(pos + 4, pos + 4 + len));
        pos += 4 + len;
      }
      const rem = chunk.length - pos;
      if (rem > 0) {
        if (this.buf.length - this.end < rem) {
          let cap = 4096;
          while (cap < rem)
            cap *= 2;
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
      this.buf.set(chunk, this.end);
      this.end += chunk.length;
    } else {
      let cap = 4096;
      while (cap < needed)
        cap *= 2;
      const next = new Uint8Array(cap);
      next.set(this.buf.subarray(this.start, this.end), 0);
      next.set(chunk, rem);
      this.buf = next;
      this.start = 0;
      this.end = needed;
    }
    while (this.end - this.start >= 4) {
      const i = this.start;
      const len = (this.buf[i] << 24 | this.buf[i + 1] << 16 | this.buf[i + 2] << 8 | this.buf[i + 3]) >>> 0;
      if (len === 0 || len > this.maxFrame)
        throw new Error(`frame of ${len} bytes refused`);
      if (this.end - i < 4 + len)
        break;
      frames.push(this.buf.subarray(i + 4, i + 4 + len));
      this.start = i + 4 + len;
    }
    if (this.start === this.end && this.buf.length > 64 * 1024) {
      this.buf = EMPTY;
      this.start = 0;
      this.end = 0;
    }
    return frames;
  }
}

// clients/ts/src/errors.ts
class LdpError extends Error {
  kind;
  constructor(message, kind = "internal") {
    super(message);
    this.kind = kind;
    this.name = new.target.name;
  }
  get invalid() {
    return this.kind === "invalid";
  }
  get conflict() {
    return this.kind === "conflict";
  }
  get notFound() {
    return this.kind === "notFound";
  }
  get permission() {
    return this.kind === "permission";
  }
  get unavailable() {
    return this.kind === "unavailable";
  }
  get unknown() {
    return this.kind === "unknown";
  }
  get full() {
    return this.kind === "full";
  }
  get timeout() {
    return this.kind === "timeout";
  }
}
class RefusedError extends LdpError {
  constructor(message) {
    super(message, "permission");
  }
}

class RateLimitedError extends LdpError {
  constructor(message) {
    super(message, "rateLimited");
  }
}

class IncompatibleVersionError extends LdpError {
  constructor(message) {
    super(message, "incompatibleVersion");
  }
}

class UnreachableError extends LdpError {
  constructor(message) {
    super(message, "unreachable");
  }
}

class ClosedError extends LdpError {
  constructor(message) {
    super(message, "closed");
  }
}

class TimeoutError extends LdpError {
  constructor(message) {
    super(message, "timeout");
  }
}

class NoRespondersError extends LdpError {
  constructor(message) {
    super(message, "noResponders");
  }
}

class UnknownError extends LdpError {
  constructor(message) {
    super(message, "unknown");
  }
}
function kvErrorKind(code) {
  switch (code) {
    case KV_NOT_FOUND:
      return "notFound";
    case KV_PERMISSION:
      return "permission";
    case KV_CONFLICT:
      return "conflict";
    case KV_UNAVAILABLE:
    case KV_MOVED:
      return "unavailable";
    case KV_UNKNOWN:
      return "unknown";
    case KV_INVALID:
      return "invalid";
    case KV_FULL:
      return "full";
    default:
      return "internal";
  }
}
function statusErrorKind(status) {
  switch (status) {
    case 400:
    case 422:
      return "invalid";
    case 401:
    case 403:
      return "permission";
    case 404:
      return "notFound";
    case 409:
      return "conflict";
    case 413:
      return "tooLarge";
    case 429:
      return "rateLimited";
    case 503:
      return "unavailable";
    case 507:
      return "full";
    default:
      return status >= 400 && status < 500 ? "invalid" : "internal";
  }
}

class KvError extends LdpError {
  code;
  constructor(message, code) {
    super(message, kvErrorKind(code));
    this.code = code;
  }
}

class QueueError extends LdpError {
  code;
  constructor(message, code) {
    super(message, kvErrorKind(code));
    this.code = code;
  }
}

class LockError extends LdpError {
  code;
  constructor(message, code) {
    super(message, kvErrorKind(code));
    this.code = code;
  }
}

class TimerError extends LdpError {
  code;
  constructor(message, code) {
    super(message, kvErrorKind(code));
    this.code = code;
  }
}

class SqlError extends LdpError {
  code;
  status;
  session;
  constructor(message, code, status, session) {
    super(`${message} (${code})`, code === "40003" ? "unknown" : statusErrorKind(status));
    this.code = code;
    this.status = status;
    this.session = session;
  }
  get retry() {
    return this.conflict;
  }
}

class ResourceError extends LdpError {
  status;
  constructor(status, message) {
    super(message, statusErrorKind(status));
    this.status = status;
  }
}
function wholeSecs(name, value) {
  if (value === undefined)
    return;
  if (!Number.isInteger(value) || value < 0) {
    throw new LdpError(`${name} must be whole seconds (a non-negative integer), got ${value}`, "invalid");
  }
  return value;
}

// clients/ts/src/index.ts
import { connect as tlsConnect } from "node:tls";

// clients/ts/src/searchwire.ts
var SEARCH_INVALID = 1;
var SEARCH_UNAUTHENTICATED = 2;
var SEARCH_PERMISSION = 3;
var SEARCH_NOT_FOUND = 4;
var SEARCH_UNAVAILABLE = 5;
var SEARCH_MEMORY_FULL = 6;
var SEARCH_CONFLICT = 7;
var SEARCH_INTERNAL = 8;
var SEARCH_PAYLOAD_TOO_LARGE = 9;
function searchCodeToStatus(code) {
  switch (code) {
    case SEARCH_INVALID:
      return 400;
    case SEARCH_UNAUTHENTICATED:
      return 401;
    case SEARCH_PERMISSION:
      return 403;
    case SEARCH_NOT_FOUND:
      return 404;
    case SEARCH_CONFLICT:
      return 409;
    case SEARCH_PAYLOAD_TOO_LARGE:
      return 413;
    case SEARCH_UNAVAILABLE:
      return 503;
    case SEARCH_MEMORY_FULL:
      return 507;
    default:
      return 500;
  }
}
function statusToSearchCode(status) {
  switch (status) {
    case 400:
      return SEARCH_INVALID;
    case 401:
      return SEARCH_UNAUTHENTICATED;
    case 403:
      return SEARCH_PERMISSION;
    case 404:
      return SEARCH_NOT_FOUND;
    case 409:
      return SEARCH_CONFLICT;
    case 413:
      return SEARCH_PAYLOAD_TOO_LARGE;
    case 503:
      return SEARCH_UNAVAILABLE;
    case 507:
      return SEARCH_MEMORY_FULL;
    default:
      return SEARCH_INTERNAL;
  }
}

class SearchError extends LdpError {
  code;
  status;
  constructor(codeOrStatus, message, isWireCode = false) {
    const status = isWireCode ? searchCodeToStatus(codeOrStatus) : codeOrStatus;
    super(message, statusErrorKind(status));
    this.status = status;
    this.code = isWireCode ? codeOrStatus : statusToSearchCode(codeOrStatus);
  }
}
var OP_LIST_COLLECTIONS = 1;
var OP_GET_COLLECTION = 2;
var OP_ENSURE_COLLECTION = 3;
var OP_DELETE_COLLECTION = 4;
var OP_GET_DOC = 5;
var OP_UPSERT_DOC = 6;
var OP_PATCH_DOC = 7;
var OP_DELETE_DOC = 8;
var OP_DELETE_WHERE = 9;
var OP_IMPORT_DOCS = 10;
var OP_SEARCH = 11;
var OP_MULTI_SEARCH = 12;
var OP_DIFF_SCHEMA = 13;
var OP_CREATE_SNAPSHOT = 14;
var OP_CLOSE_SNAPSHOT = 15;
var REPLY_ERROR = 0;
var REPLY_COLLECTIONS = 1;
var REPLY_COLLECTION = 2;
var REPLY_ENSURED = 3;
var REPLY_DELETED = 4;
var REPLY_DOC = 5;
var REPLY_DELETED_COUNT = 6;
var REPLY_IMPORT_RESULT = 7;
var REPLY_SEARCH_RESULT = 8;
var REPLY_MULTI_SEARCH_RESULT = 9;
var REPLY_SCHEMA_DIFF = 10;
var REPLY_SNAPSHOT = 11;
var textEncoder = new TextEncoder;
var textDecoder = new TextDecoder;

class Writer2 {
  buf;
  view;
  pos = 0;
  constructor(initial = 256) {
    this.buf = new Uint8Array(initial);
    this.view = new DataView(this.buf.buffer);
  }
  grow(need) {
    const req = this.pos + need;
    if (req <= this.buf.length)
      return;
    let cap = this.buf.length;
    while (cap < req)
      cap *= 2;
    const next = new Uint8Array(cap);
    next.set(this.buf.subarray(0, this.pos));
    this.buf = next;
    this.view = new DataView(this.buf.buffer);
  }
  u8(v) {
    this.grow(1);
    this.buf[this.pos++] = v & 255;
  }
  u16(v) {
    this.grow(2);
    this.view.setUint16(this.pos, v, false);
    this.pos += 2;
  }
  u32(v) {
    this.grow(4);
    this.view.setUint32(this.pos, v, false);
    this.pos += 4;
  }
  i64(v) {
    this.grow(8);
    this.view.setBigInt64(this.pos, typeof v === "bigint" ? v : BigInt(Math.trunc(v)), false);
    this.pos += 8;
  }
  f32le(v) {
    this.grow(4);
    this.view.setFloat32(this.pos, v, true);
    this.pos += 4;
  }
  f64(v) {
    this.grow(8);
    this.view.setFloat64(this.pos, v, false);
    this.pos += 8;
  }
  varuint(n) {
    let v = n >>> 0;
    while (true) {
      let b = v & 127;
      v >>>= 7;
      if (v !== 0)
        b |= 128;
      this.u8(b);
      if (v === 0)
        break;
    }
  }
  vbytes(b) {
    this.varuint(b.byteLength);
    this.grow(b.byteLength);
    this.buf.set(b, this.pos);
    this.pos += b.byteLength;
  }
  vstr(s) {
    this.vbytes(textEncoder.encode(s));
  }
  optVstr(s) {
    if (s !== undefined && s !== null) {
      this.u8(1);
      this.vstr(s);
    } else {
      this.u8(0);
    }
  }
  vstrs(items) {
    const arr = items ?? [];
    this.varuint(arr.length);
    for (let i = 0;i < arr.length; i++)
      this.vstr(arr[i]);
  }
  finish() {
    return this.buf.subarray(0, this.pos);
  }
}

class Reader2 {
  buf;
  view;
  pos = 0;
  constructor(buf) {
    this.buf = buf;
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  ensure(n) {
    if (this.pos + n > this.buf.byteLength) {
      throw new Error("truncated search reply");
    }
  }
  u8() {
    this.ensure(1);
    return this.buf[this.pos++];
  }
  u16() {
    this.ensure(2);
    const v = this.view.getUint16(this.pos, false);
    this.pos += 2;
    return v;
  }
  u32() {
    this.ensure(4);
    const v = this.view.getUint32(this.pos, false);
    this.pos += 4;
    return v;
  }
  u64() {
    this.ensure(8);
    const v = this.view.getBigUint64(this.pos, false);
    this.pos += 8;
    return Number(v);
  }
  i64() {
    this.ensure(8);
    const v = this.view.getBigInt64(this.pos, false);
    this.pos += 8;
    return Number(v);
  }
  timestamp() {
    this.ensure(8);
    const v = this.view.getBigInt64(this.pos, false);
    this.pos += 8;
    const ms = v >= 0n ? v / 1000n : (v - 999n) / 1000n;
    return new Date(Number(ms));
  }
  f32() {
    this.ensure(4);
    const v = this.view.getFloat32(this.pos, false);
    this.pos += 4;
    return v;
  }
  f64() {
    this.ensure(8);
    const v = this.view.getFloat64(this.pos, false);
    this.pos += 8;
    return v;
  }
  varuint() {
    let result = 0;
    let shift = 0;
    for (let i = 0;i < 5; i++) {
      const b = this.u8();
      result |= (b & 127) << shift;
      if ((b & 128) === 0)
        return result >>> 0;
      shift += 7;
    }
    throw new Error("varuint overflow");
  }
  vbytes() {
    const len = this.varuint();
    this.ensure(len);
    const out = this.buf.subarray(this.pos, this.pos + len);
    this.pos += len;
    return out;
  }
  vstr() {
    return textDecoder.decode(this.vbytes());
  }
  optVstr() {
    return this.u8() !== 0 ? this.vstr() : undefined;
  }
}
function encodeStrength(s) {
  switch (s) {
    case "primary":
      return 1;
    case "secondary":
      return 2;
    case "tertiary":
      return 3;
    case "quaternary":
      return 4;
    default:
      return 0;
  }
}
function decodeStrength(v) {
  switch (v) {
    case 1:
      return "primary";
    case 2:
      return "secondary";
    case 3:
      return "tertiary";
    case 4:
      return "quaternary";
    default:
      return;
  }
}
function putFieldSpecs(w, fields) {
  w.varuint(fields.length);
  for (const f of fields) {
    w.vstr(f.name);
    w.vstr(f.type);
    let flags = 0;
    if (f.required)
      flags |= 1 << 0;
    if (f.facet)
      flags |= 1 << 1;
    if (f.sort)
      flags |= 1 << 2;
    if (f.caseInsensitive)
      flags |= 1 << 3;
    if (f.reference !== undefined)
      flags |= 1 << 4;
    if (f.locale !== undefined)
      flags |= 1 << 5;
    if (f.collation !== undefined)
      flags |= 1 << 6;
    if (f.stem)
      flags |= 1 << 7;
    if (f.foldAccents)
      flags |= 1 << 8;
    if (f.fields && f.fields.length > 0)
      flags |= 1 << 9;
    w.u16(flags);
    if (f.reference !== undefined)
      w.vstr(f.reference);
    if (f.locale !== undefined)
      w.vstr(f.locale);
    if (f.collation !== undefined) {
      const s = encodeStrength(f.collation.strength);
      w.u8(s | (f.collation.numeric ? 128 : 0));
    }
    if (f.fields && f.fields.length > 0)
      putFieldSpecs(w, f.fields);
  }
}
function getFieldSpec(r) {
  const name = r.vstr();
  const type = r.vstr();
  const flags = r.u16();
  const spec = { name, type };
  if (flags & 1 << 0)
    spec.required = true;
  if (flags & 1 << 1)
    spec.facet = true;
  if (flags & 1 << 2)
    spec.sort = true;
  if (flags & 1 << 3)
    spec.caseInsensitive = true;
  if (flags & 1 << 4)
    spec.reference = r.vstr();
  if (flags & 1 << 5)
    spec.locale = r.vstr();
  if (flags & 1 << 6) {
    const b = r.u8();
    const col = {};
    const st = decodeStrength(b & 127);
    if (st)
      col.strength = st;
    if (b & 128)
      col.numeric = true;
    spec.collation = col;
  }
  if (flags & 1 << 7)
    spec.stem = true;
  if (flags & 1 << 8)
    spec.foldAccents = true;
  if (flags & 1 << 9)
    spec.fields = getFieldSpecs(r);
  return spec;
}
function getFieldSpecs(r) {
  const n = r.varuint();
  const out = new Array(n);
  for (let i = 0;i < n; i++) {
    out[i] = getFieldSpec(r);
  }
  return out;
}
function getCollectionInfo(r) {
  const name = r.vstr();
  const createdAt = r.timestamp();
  const fields = getFieldSpecs(r);
  const documents = r.u64();
  const segments = r.u32();
  const indexBytes = r.u64();
  const schemaVersion = r.u32();
  const reindexing = r.u8() !== 0;
  const unfitDocuments = r.u64();
  const unfitExample = r.optVstr();
  return {
    name,
    createdAt,
    fields,
    documents,
    segments,
    indexBytes,
    schemaVersion,
    reindexing,
    unfitDocuments,
    unfitExample
  };
}
function putParam2(w, p) {
  if (p === null || p === undefined) {
    w.u8(0);
  } else if (typeof p === "boolean") {
    w.u8(p ? 2 : 1);
  } else if (typeof p === "bigint") {
    w.u8(3);
    w.i64(p);
  } else if (typeof p === "number") {
    if (Number.isInteger(p) && Number.isSafeInteger(p)) {
      w.u8(3);
      w.i64(p);
    } else {
      w.u8(4);
      w.f64(p);
    }
  } else if (typeof p === "string") {
    w.u8(5);
    w.vstr(p);
  } else if (p instanceof Date) {
    w.u8(5);
    w.vstr(p.toISOString());
  } else if (Array.isArray(p)) {
    w.u8(6);
    w.varuint(p.length);
    for (let i = 0;i < p.length; i++)
      putParam2(w, p[i]);
  } else {
    throw new Error(`unsupported search parameter type: ${typeof p}`);
  }
}
function putParams(w, params) {
  const arr = params ?? [];
  w.varuint(arr.length);
  for (let i = 0;i < arr.length; i++)
    putParam2(w, arr[i]);
}
function putSearchQuery(w, query) {
  const q = resolveQuery(query);
  let flags = 0;
  if (q.q !== undefined)
    flags |= 1 << 0;
  if (q.queryBy && q.queryBy.length > 0)
    flags |= 1 << 1;
  if (q.where !== undefined)
    flags |= 1 << 2;
  if (q.params && q.params.length > 0)
    flags |= 1 << 3;
  if (q.sort && q.sort.length > 0)
    flags |= 1 << 4;
  if (q.vector !== undefined)
    flags |= 1 << 5;
  if (q.include && q.include.length > 0)
    flags |= 1 << 6;
  if (q.exclude && q.exclude.length > 0)
    flags |= 1 << 7;
  if (q.join && q.join.length > 0)
    flags |= 1 << 8;
  if (q.facets && q.facets.length > 0)
    flags |= 1 << 9;
  if (q.limit !== undefined)
    flags |= 1 << 10;
  if (q.offset !== undefined)
    flags |= 1 << 11;
  if (q.link && q.link.length > 0)
    flags |= 1 << 12;
  if (q.snapshot !== undefined)
    flags |= 1 << 13;
  w.u16(flags);
  if (q.q !== undefined)
    w.vstr(q.q);
  if (q.queryBy && q.queryBy.length > 0)
    w.vstrs(q.queryBy);
  if (q.where !== undefined)
    w.vstr(q.where);
  if (q.params && q.params.length > 0)
    putParams(w, q.params);
  if (q.sort && q.sort.length > 0)
    w.vstrs(q.sort);
  if (q.vector !== undefined) {
    w.vstr(q.vector.field);
    const vals = q.vector.values;
    w.varuint(vals.length);
    for (let i = 0;i < vals.length; i++)
      w.f32le(vals[i]);
  }
  if (q.include && q.include.length > 0) {
    w.varuint(q.include.length);
    for (const inc of q.include) {
      if (typeof inc === "string") {
        w.u8(0);
        w.vstr(inc);
      } else {
        w.u8(1);
        w.vstr(inc.field);
        w.optVstr(inc.where);
        w.vstrs(inc.fields);
      }
    }
  }
  if (q.exclude && q.exclude.length > 0)
    w.vstrs(q.exclude);
  if (q.join && q.join.length > 0) {
    w.varuint(q.join.length);
    for (const j of q.join) {
      if (typeof j === "string") {
        w.vstr(j);
        w.optVstr(undefined);
        w.vstrs(undefined);
      } else {
        w.vstr(j.collection);
        w.optVstr(j.where);
        w.vstrs(j.fields);
      }
    }
  }
  if (q.facets && q.facets.length > 0) {
    w.varuint(q.facets.length);
    for (const raw of q.facets) {
      const f = typeof raw === "string" ? { field: raw } : raw;
      w.vstr(f.field);
      let ff = 0;
      if (f.collection !== undefined)
        ff |= 1 << 0;
      if (f.selected && f.selected.length > 0)
        ff |= 1 << 1;
      if (f.limit !== undefined)
        ff |= 1 << 2;
      if (f.prefix !== undefined)
        ff |= 1 << 3;
      if (f.returnParent)
        ff |= 1 << 4;
      w.u8(ff);
      if (f.collection !== undefined)
        w.vstr(f.collection);
      if (f.selected && f.selected.length > 0)
        putParams(w, f.selected);
      if (f.limit !== undefined)
        w.varuint(f.limit);
      if (f.prefix !== undefined)
        w.vstr(f.prefix);
    }
  }
  if (q.limit !== undefined)
    w.varuint(q.limit);
  if (q.offset !== undefined)
    w.varuint(q.offset);
  if (q.link && q.link.length > 0) {
    w.varuint(q.link.length);
    for (const l of q.link) {
      w.vstr(l.catalog);
      w.vstr(l.collection);
      w.vstr(l.from);
      w.optVstr(l.to);
      w.optVstr(l.as);
      w.optVstr(l.where);
      w.vstrs(l.fields);
    }
  }
  if (q.snapshot !== undefined)
    w.vstr(q.snapshot);
}
function getSearchResult(r) {
  const found = r.u64();
  const searchTimeMs = r.u64();
  const nhits = r.varuint();
  const hits = new Array(nhits);
  for (let i = 0;i < nhits; i++) {
    const rawDoc = r.vbytes();
    const document = JSON.parse(textDecoder.decode(rawDoc));
    const hflags = r.u8();
    const hit = { document };
    if (hflags & 1 << 0)
      hit.score = r.f32();
    if (hflags & 1 << 1)
      hit.vectorDistance = r.f32();
    if (hflags & 1 << 2) {
      const ng = r.varuint();
      const geo = {};
      for (let j = 0;j < ng; j++) {
        geo[r.vstr()] = r.f64();
      }
      hit.geoDistanceMeters = geo;
    }
    hits[i] = hit;
  }
  const nfacets = r.varuint();
  const facets = {};
  for (let i = 0;i < nfacets; i++) {
    const key = r.vstr();
    const ncounts = r.varuint();
    const counts = new Array(ncounts);
    for (let j = 0;j < ncounts; j++) {
      const tag = r.u8();
      let value;
      if (tag === 0)
        value = r.vstr();
      else if (tag === 1)
        value = r.i64();
      else if (tag === 2)
        value = r.f64();
      else if (tag === 3)
        value = r.u8() !== 0;
      else
        throw new Error(`unknown facet value tag ${tag}`);
      const count = r.u64();
      const cflags = r.u8();
      const item = { value, count };
      if (cflags & 1 << 0)
        item.selected = true;
      if (cflags & 1 << 1) {
        item.parent = JSON.parse(textDecoder.decode(r.vbytes()));
      }
      counts[j] = item;
    }
    let stats;
    if (r.u8() !== 0) {
      stats = { min: r.f64(), max: r.f64(), sum: r.f64(), avg: r.f64() };
    }
    facets[key] = stats ? { counts, stats } : { counts };
  }
  return { found, searchTimeMs, hits, facets };
}
function docBytes(doc) {
  if (doc instanceof Uint8Array)
    return doc;
  if (typeof doc === "string")
    return textEncoder.encode(doc);
  return textEncoder.encode(JSON.stringify(doc));
}
function encodeListCollections(catalog) {
  const w = new Writer2(64);
  w.u8(OP_LIST_COLLECTIONS);
  w.vstr(catalog);
  return w.finish();
}
function encodeGetCollection(catalog, name) {
  const w = new Writer2(96);
  w.u8(OP_GET_COLLECTION);
  w.vstr(catalog);
  w.vstr(name);
  return w.finish();
}
function encodeEnsureCollection(catalog, name, spec) {
  const w = new Writer2(256);
  w.u8(OP_ENSURE_COLLECTION);
  w.vstr(catalog);
  w.vstr(name);
  putFieldSpecs(w, spec.fields);
  return w.finish();
}
function encodeDeleteCollection(catalog, name) {
  const w = new Writer2(96);
  w.u8(OP_DELETE_COLLECTION);
  w.vstr(catalog);
  w.vstr(name);
  return w.finish();
}
function encodeGetDoc(catalog, collection, id) {
  const w = new Writer2(128);
  w.u8(OP_GET_DOC);
  w.vstr(catalog);
  w.vstr(collection);
  w.vstr(id);
  return w.finish();
}
function encodeUpsertDoc(catalog, collection, doc) {
  const raw = docBytes(doc);
  const w = new Writer2(96 + raw.byteLength);
  w.u8(OP_UPSERT_DOC);
  w.vstr(catalog);
  w.vstr(collection);
  w.vbytes(raw);
  return w.finish();
}
function encodePatchDoc(catalog, collection, id, patch) {
  const raw = docBytes(patch);
  const w = new Writer2(96 + raw.byteLength);
  w.u8(OP_PATCH_DOC);
  w.vstr(catalog);
  w.vstr(collection);
  w.vstr(id);
  w.vbytes(raw);
  return w.finish();
}
function encodeDeleteDoc(catalog, collection, id) {
  const w = new Writer2(128);
  w.u8(OP_DELETE_DOC);
  w.vstr(catalog);
  w.vstr(collection);
  w.vstr(id);
  return w.finish();
}
function encodeDeleteWhere(catalog, collection, request) {
  const opts = resolveQuery(request);
  const w = new Writer2(160);
  w.u8(OP_DELETE_WHERE);
  w.vstr(catalog);
  w.vstr(collection);
  w.optVstr(opts.where);
  putParams(w, opts.params);
  w.optVstr(opts.q);
  w.vstrs(opts.queryBy);
  return w.finish();
}
function encodeImportDocs(catalog, collection, docs) {
  const w = new Writer2(256 + docs.length * 64);
  w.u8(OP_IMPORT_DOCS);
  w.vstr(catalog);
  w.vstr(collection);
  w.varuint(docs.length);
  for (let i = 0;i < docs.length; i++)
    w.vbytes(docBytes(docs[i]));
  return w.finish();
}
function encodeSearch2(catalog, collection, query) {
  const w = new Writer2(256);
  w.u8(OP_SEARCH);
  w.vstr(catalog);
  w.vstr(collection);
  putSearchQuery(w, query);
  return w.finish();
}
function encodeMultiSearch(searches) {
  const w = new Writer2(512);
  w.u8(OP_MULTI_SEARCH);
  w.varuint(searches.length);
  for (const item of searches) {
    w.optVstr(item.namespace);
    w.vstr(item.catalog);
    w.vstr(item.collection);
    putSearchQuery(w, item);
  }
  return w.finish();
}
function encodeDiffSchema(catalog, name, spec) {
  const w = new Writer2(256);
  w.u8(OP_DIFF_SCHEMA);
  w.vstr(catalog);
  w.vstr(name);
  putFieldSpecs(w, spec.fields);
  return w.finish();
}
function encodeCreateSnapshot(catalog) {
  const w = new Writer2(64);
  w.u8(OP_CREATE_SNAPSHOT);
  w.vstr(catalog);
  return w.finish();
}
function encodeCloseSnapshot(catalog, snapshot) {
  const w = new Writer2(128);
  w.u8(OP_CLOSE_SNAPSHOT);
  w.vstr(catalog);
  w.vstr(snapshot);
  return w.finish();
}
function decodeSearchReply(buf) {
  const r = new Reader2(buf);
  const tag = r.u8();
  switch (tag) {
    case REPLY_ERROR:
      return { kind: "error", error: { code: r.u8(), message: r.vstr() } };
    case REPLY_COLLECTIONS: {
      const n = r.varuint();
      const collections = new Array(n);
      for (let i = 0;i < n; i++)
        collections[i] = getCollectionInfo(r);
      return { kind: "collections", collections };
    }
    case REPLY_COLLECTION:
      return { kind: "collection", collection: getCollectionInfo(r) };
    case REPLY_ENSURED: {
      const code = r.u8();
      const applied = code === 0 ? "created" : code === 1 ? "updated" : "unchanged";
      const collection = getCollectionInfo(r);
      return { kind: "ensured", applied: { applied, collection } };
    }
    case REPLY_DELETED:
      return { kind: "deleted", deleted: r.u8() !== 0 };
    case REPLY_DOC: {
      const found = r.u8() !== 0;
      const raw = found ? r.vbytes() : new Uint8Array(0);
      return { kind: "doc", found, raw };
    }
    case REPLY_DELETED_COUNT:
      return { kind: "deleted_count", numDeleted: r.u64() };
    case REPLY_IMPORT_RESULT: {
      const n = r.varuint();
      const results = new Array(n);
      for (let i = 0;i < n; i++) {
        const ok = r.u8() !== 0;
        const id = r.vstr();
        const error = ok ? undefined : r.vstr();
        results[i] = ok ? { ok: true, id } : { ok: false, id, error };
      }
      return { kind: "import_result", results };
    }
    case REPLY_SEARCH_RESULT:
      return { kind: "search_result", result: getSearchResult(r) };
    case REPLY_MULTI_SEARCH_RESULT: {
      const n = r.varuint();
      const results = new Array(n);
      for (let i = 0;i < n; i++) {
        if (r.u8() !== 0) {
          results[i] = { ok: true, result: getSearchResult(r) };
        } else {
          results[i] = { ok: false, error: { code: r.u8(), message: r.vstr() } };
        }
      }
      return { kind: "multi_search_result", results };
    }
    case REPLY_SCHEMA_DIFF: {
      const flags = r.u8();
      const exists = (flags & 1 << 0) !== 0;
      const inSync = (flags & 1 << 1) !== 0;
      const reindexRequired = (flags & 1 << 2) !== 0;
      const schemaVersion = r.u32();
      const added = getFieldSpecs(r);
      const removed = getFieldSpecs(r);
      const nChanged = r.varuint();
      const changed = new Array(nChanged);
      for (let i = 0;i < nChanged; i++) {
        const name = r.vstr();
        const before = getFieldSpec(r);
        const after = getFieldSpec(r);
        changed[i] = { name, before, after };
      }
      const nUnchanged = r.varuint();
      const unchanged = new Array(nUnchanged);
      for (let i = 0;i < nUnchanged; i++)
        unchanged[i] = r.vstr();
      return {
        kind: "schemaDiff",
        diff: { exists, inSync, schemaVersion, added, removed, changed, unchanged, reindexRequired }
      };
    }
    case REPLY_SNAPSHOT:
      return { kind: "snapshot", id: r.vstr(), idleTimeoutMs: r.u32() };
    default:
      throw new Error(`unknown search reply tag ${tag}`);
  }
}
// clients/ts/src/tls.ts
import { createHash } from "node:crypto";
import nodeTls from "node:tls";
var SERVER_NAME = "cluster.ldp";
var KEY_EXCHANGE = "X25519MLKEM768";
var NO_PIN = "the connection string names no cluster (its ?pin= is missing): copy the connection string from the web interface";
function splitPin(seeds) {
  const out = [];
  let pin;
  for (const seed of seeds) {
    const q = seed.indexOf("?");
    const addr = (q < 0 ? seed : seed.slice(0, q)).trim();
    if (q >= 0) {
      for (const param of seed.slice(q + 1).split("&")) {
        if (!param)
          continue;
        const eq = param.indexOf("=");
        const key = eq < 0 ? param : param.slice(0, eq);
        const value = eq < 0 ? "" : param.slice(eq + 1);
        if (key === "pin") {
          if (!value)
            throw new Error("connection string option 'pin=' is empty");
          if (pin !== undefined && pin !== value) {
            throw new Error("connection string carries different pin= values");
          }
          pin = value;
        } else {
          throw new Error(`unknown connection string option '${param}' (known: pin=)`);
        }
      }
    }
    if (addr)
      out.push(addr);
  }
  return { seeds: out, pin };
}
function fingerprint(der) {
  return createHash("sha256").update(der).digest("base64url");
}
function pem(der) {
  const b64 = Buffer.from(der).toString("base64");
  return `-----BEGIN CERTIFICATE-----
${b64.match(/.{1,64}/g).join(`
`)}
-----END CERTIFICATE-----
`;
}
var MAX_CACHED_ROOTS = 64;
var resolvedRoots = new Map;
var inflightRoots = new Map;
function rootFor(hostname, port, pin, timeoutMs) {
  const cached = resolvedRoots.get(pin);
  if (cached !== undefined) {
    resolvedRoots.delete(pin);
    resolvedRoots.set(pin, cached);
    return Promise.resolve(cached);
  }
  const key = `${hostname}\x00${port}\x00${pin}`;
  const inflight = inflightRoots.get(key);
  if (inflight)
    return inflight;
  const p = new Promise((resolve, reject) => {
    let settled = false;
    const done = (err, certPem) => {
      if (settled)
        return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (err)
        reject(err);
      else
        resolve(certPem);
    };
    const socket = nodeTls.connect({
      host: hostname,
      port,
      servername: SERVER_NAME,
      rejectUnauthorized: false,
      minVersion: "TLSv1.3",
      ecdhCurve: KEY_EXCHANGE
    });
    const timer = setTimeout(() => done(new Error("timed out")), Math.max(1, timeoutMs));
    socket.once("secureConnect", () => {
      let cert = socket.getPeerCertificate(true);
      const seen = new Set;
      while (cert?.raw && !seen.has(cert.fingerprint256)) {
        seen.add(cert.fingerprint256);
        if (fingerprint(cert.raw) === pin) {
          done(null, pem(cert.raw));
          return;
        }
        cert = cert.issuerCertificate;
      }
      done(new Error("the node's certificate is not from the cluster the connection string names (its pin= differs)"));
    });
    socket.once("error", (e) => done(e instanceof Error ? e : new Error(String(e))));
    socket.once("close", () => done(new Error("closed during the TLS handshake")));
  }).then((certPem) => {
    resolvedRoots.delete(pin);
    if (resolvedRoots.size >= MAX_CACHED_ROOTS) {
      const oldest = resolvedRoots.keys().next().value;
      if (oldest !== undefined)
        resolvedRoots.delete(oldest);
    }
    resolvedRoots.set(pin, certPem);
    return certPem;
  });
  inflightRoots.set(key, p);
  const cleanup = () => {
    if (inflightRoots.get(key) === p)
      inflightRoots.delete(key);
  };
  p.then(cleanup, cleanup);
  return p;
}

// clients/ts/src/index.ts
var nowMs = () => typeof performance !== "undefined" ? performance.now() : Date.now();
function pathSegment(s) {
  if (s === "." || s === ".." || s.includes("\x00")) {
    throw new LdpError(`'${s}' cannot be used as a name or id in a path segment`, "invalid");
  }
  return encodeURIComponent(s);
}

class InFlightDisconnectError extends ClosedError {
}

class Consumer {
  client;
  queue;
  name;
  maxBatch = 64;
  startFromNew = false;
  subjectFilter = "";
  buffered = [];
  constructor(client, queue, name) {
    this.client = client;
    this.queue = queue;
    this.name = name;
  }
  batch(size) {
    this.maxBatch = Math.max(1, size);
    return this;
  }
  fromNew() {
    this.startFromNew = true;
    return this;
  }
  filter(pattern) {
    this.subjectFilter = pattern;
    return this;
  }
  async poll(waitMs = 1000) {
    const next = this.buffered.shift();
    if (next)
      return next;
    const reply = await this.client.queueRequest(this.queue, {
      op: "fetch",
      consumer: this.name,
      max: this.maxBatch,
      waitMs: Math.max(0, Math.round(waitMs)),
      fromNew: this.startFromNew,
      filter: this.subjectFilter
    });
    if (reply.kind !== "messages")
      throw new QueueError("unexpected reply", 0);
    if (reply.missed) {
      this.buffered.push({ kind: "missed", from: reply.missed[0], to: reply.missed[1] });
    }
    for (const m of reply.messages) {
      this.buffered.push({ kind: "message", message: this.client.wrapDelivered(m) });
    }
    return this.buffered.shift() ?? null;
  }
  async ack(seqs, opts) {
    if (seqs.length === 0)
      return;
    const reply = await this.client.queueRequest(this.queue, {
      op: "ack",
      consumer: this.name,
      seqs,
      sync: opts?.sync
    });
    if (reply.kind !== "ok")
      throw new QueueError("unexpected reply", 0);
  }
  async nack(seqs, opts) {
    if (seqs.length === 0)
      return;
    const reply = await this.client.queueRequest(this.queue, {
      op: "nack",
      consumer: this.name,
      seqs,
      delayMs: Math.max(0, Math.round(opts?.delay ?? 0))
    });
    if (reply.kind !== "ok")
      throw new QueueError("unexpected reply", 0);
  }
  async extend(seqs, opts) {
    if (seqs.length === 0)
      return;
    const reply = await this.client.queueRequest(this.queue, {
      op: "extend",
      consumer: this.name,
      seqs,
      extendMs: Math.max(0, Math.round(opts?.lease ?? 0))
    });
    if (reply.kind !== "ok")
      throw new QueueError("unexpected reply", 0);
  }
  keepAlive(seqs, opts) {
    const list = typeof seqs === "bigint" ? [seqs] : [...seqs];
    let stopped = list.length === 0;
    const lease = Math.max(1000, Math.min(3600000, Math.round(opts?.leaseMs ?? 30000)));
    const interval = Math.max(50, Math.round(opts?.intervalMs ?? Math.max(250, Math.floor(lease / 3))));
    let timer = null;
    let inFlight = false;
    const stop = () => {
      if (stopped)
        return;
      stopped = true;
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };
    if (!stopped) {
      timer = setInterval(() => {
        if (stopped || inFlight)
          return;
        inFlight = true;
        this.extend(list, { lease }).catch((err) => {
          if (err instanceof ClosedError) {
            stop();
            return;
          }
          opts?.onError?.(err);
        }).finally(() => {
          inFlight = false;
        });
      }, interval);
      timer.unref?.();
    }
    return {
      stop,
      get stopped() {
        return stopped;
      },
      [Symbol.dispose]: stop,
      async [Symbol.asyncDispose]() {
        stop();
      }
    };
  }
  pause() {
    return this.client._consumerPauseAction(this.queue, this.name, "pause");
  }
  resume() {
    return this.client._consumerPauseAction(this.queue, this.name, "resume");
  }
  setControls(controls) {
    return this.client._setConsumerControls(this.queue, this.name, controls);
  }
  delete() {
    return this.client._deleteConsumer(this.queue, this.name);
  }
}
function toBigIntSeq(v) {
  return typeof v === "bigint" ? v : BigInt(Math.trunc(v));
}
function assertQueueSeg(what, value) {
  if (!value || value.includes("/") || value.includes("?") || value.includes("#")) {
    throw new TypeError(`invalid ${what} name '${value}'`);
  }
}

class DatabaseHandle {
  client;
  name;
  constructor(client, name) {
    this.client = client;
    this.name = name;
  }
  sql(query, values, opts) {
    return this.client._sql(this.name, query, values, opts);
  }
  sqlStale(query, values, opts) {
    return this.sql(query, values, { stale: true, minLsn: opts?.minLsn });
  }
  sqlStream(query, values, opts) {
    return this.client._sqlStream(this.name, query, values, opts);
  }
  sqlStreamStale(query, values, opts) {
    return this.sqlStream(query, values, { stale: true, minLsn: opts?.minLsn });
  }
  async outboxStatus() {
    const answer = await this.client.adminRequest("GET", `/databases/${pathSegment(this.name)}/outbox`);
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    return parseOutboxStatus(answer.json() ?? {});
  }
  async syncsStatus() {
    const answer = await this.client.adminRequest("GET", `/databases/${pathSegment(this.name)}/syncs`);
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    return parseSyncsStatus(answer.json() ?? {});
  }
  async waitOutbox(opts) {
    const timeoutMs = opts?.timeoutMs !== undefined ? opts.timeoutMs + 5000 : undefined;
    const answer = await this.client.adminRequest("POST", `/databases/${pathSegment(this.name)}/outbox/wait`, serializeWaitOutbox(opts), timeoutMs);
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    return parseWaitOutboxResult(answer.json() ?? {});
  }
  async waitSync(sync, opts) {
    const timeoutMs = opts?.timeoutMs !== undefined ? opts.timeoutMs + 5000 : undefined;
    const answer = await this.client.adminRequest("POST", `/databases/${pathSegment(this.name)}/syncs/${pathSegment(sync)}/wait`, serializeWaitSync(opts), timeoutMs);
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    return parseWaitOutboxResult(answer.json() ?? {});
  }
}

class ScheduleHandle {
  client;
  name;
  constructor(client, name) {
    this.client = client;
    this.name = name;
  }
  get path() {
    return `/schedules/${pathSegment(this.name)}`;
  }
  async ensure(spec) {
    const answer = await this.client.adminRequest("PUT", this.path, serializeSchedule(spec));
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return {
      applied: parseApplied(data.applied),
      schedule: parseScheduleInfo(data.schedule ?? {})
    };
  }
  async info() {
    const answer = await this.client.adminRequest("GET", this.path);
    if (answer.ok)
      return parseScheduleInfo(answer.json());
    if (answer.status === 404)
      return null;
    throw new ResourceError(answer.status, extractAnswerError(answer));
  }
  pause() {
    return this.action("pause");
  }
  resume() {
    return this.action("resume");
  }
  run() {
    return this.action("run");
  }
  async delete() {
    const answer = await this.client.adminRequest("DELETE", this.path);
    if (answer.ok)
      return true;
    if (answer.status === 404)
      return false;
    throw new ResourceError(answer.status, extractAnswerError(answer));
  }
  async action(action) {
    const answer = await this.client.adminRequest("POST", `${this.path}/${action}`);
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    return parseScheduleInfo(answer.json());
  }
}

class QueueHandle {
  client;
  name;
  constructor(client, name) {
    this.client = client;
    this.name = name;
  }
  info() {
    assertQueueSeg("queue", this.name);
    return this.client.getQueue(this.name);
  }
  peek(opts) {
    return this.client._queuePeek(this.name, opts);
  }
  get(seq) {
    return this.client._queueGet(this.name, toBigIntSeq(seq));
  }
  delete(seq) {
    return this.deleteMany([seq]);
  }
  deleteMany(seqs) {
    return this.client._queueDelete(this.name, seqs.map(toBigIntSeq));
  }
  purge(opts) {
    return this.client._queuePurge(this.name, opts);
  }
  requeue(seqs, opts) {
    return this.client._queueRequeue(this.name, seqs.map(toBigIntSeq), false, opts);
  }
  requeueAll(opts) {
    return this.client._queueRequeue(this.name, [], true, opts);
  }
  setControls(controls) {
    return this.client._setQueueControls(this.name, controls);
  }
  pause() {
    return this.client._queuePauseAction(this.name, "pause");
  }
  resume() {
    return this.client._queuePauseAction(this.name, "resume");
  }
  consumer(name) {
    return new Consumer(this.client, this.name, name);
  }
  setConsumerControls(consumer, controls) {
    return this.consumer(consumer).setControls(controls);
  }
  pauseConsumer(consumer) {
    return this.consumer(consumer).pause();
  }
  resumeConsumer(consumer) {
    return this.consumer(consumer).resume();
  }
  deleteConsumer(consumer) {
    return this.consumer(consumer).delete();
  }
}
var I64_MIN2 = -(1n << 63n);
var I64_MAX2 = (1n << 63n) - 1n;
function toSignedI64(delta) {
  if (typeof delta === "bigint") {
    if (delta < I64_MIN2 || delta > I64_MAX2)
      throw new RangeError("delta does not fit in a signed 64-bit integer");
    return delta;
  }
  if (!Number.isSafeInteger(delta))
    throw new RangeError("delta must be a safe integer or bigint");
  return BigInt(delta);
}

class KvStore {
  client;
  name;
  constructor(client, name) {
    this.client = client;
    this.name = name;
  }
  async get(key, opts) {
    const k = typeof key === "string" ? utf82.encode(key) : key;
    const reply = await this.client.kvRequest(this.name, { op: "get", key: k, stale: opts?.stale }, Boolean(opts?.stale));
    if (reply.kind !== "value")
      throw new KvError("unexpected reply", 0);
    return reply.entry ? wrapKvEntry(reply.entry) : null;
  }
  getStale(key) {
    return this.get(key, { stale: true });
  }
  async put(key, value, opts) {
    const k = typeof key === "string" ? utf82.encode(key) : key;
    const v = typeof value === "string" ? utf82.encode(value) : value;
    const h = opts?.headers;
    const headers = !h ? EMPTY_HEADERS : Array.isArray(h) ? h : Object.entries(h);
    const reply = await this.client.kvRequest(this.name, { op: "put", key: k, headers, value: v, expect: opts?.expect, ttl: wholeSecs("ttlSecs", opts?.ttlSecs), sync: opts?.sync }, false);
    if (reply.kind !== "version")
      throw new KvError("unexpected reply", 0);
    return reply.version;
  }
  async delete(key, opts) {
    const k = typeof key === "string" ? utf82.encode(key) : key;
    const reply = await this.client.kvRequest(this.name, { op: "delete", key: k, expect: opts?.expect, sync: opts?.sync }, false);
    if (reply.kind !== "version")
      throw new KvError("unexpected reply", 0);
    return reply.version;
  }
  async incr(key, delta = 1, opts) {
    const d = toSignedI64(delta);
    const k = typeof key === "string" ? utf82.encode(key) : key;
    const reply = await this.client.kvRequest(this.name, { op: "incr", key: k, delta: d, ttl: wholeSecs("ttlSecs", opts?.ttlSecs), sync: opts?.sync }, false);
    if (reply.kind !== "incr")
      throw new KvError("unexpected reply", 0);
    return { value: reply.value, version: reply.version };
  }
  async decr(key, delta = 1, opts) {
    const d = toSignedI64(delta);
    if (d === I64_MIN2)
      throw new RangeError("delta overflow");
    return this.incr(key, -d, opts);
  }
  async scan(opts = {}) {
    const start = opts.start === undefined ? EMPTY_BYTES : typeof opts.start === "string" ? utf82.encode(opts.start) : opts.start;
    const end = opts.end === undefined ? EMPTY_BYTES : typeof opts.end === "string" ? utf82.encode(opts.end) : opts.end;
    const limit = opts.limit ?? 1000;
    const reply = await this.client.kvRequest(this.name, { op: "scan", start, end, limit, stale: opts.stale }, Boolean(opts.stale));
    if (reply.kind !== "entries")
      throw new KvError("unexpected reply", 0);
    return {
      more: reply.more,
      items: reply.items.map(({ key, entry }) => ({
        key,
        keyText: () => text2.decode(key),
        entry: wrapKvEntry(entry)
      }))
    };
  }
  scanStale(opts = {}) {
    return this.scan({ ...opts, stale: true });
  }
  batch(writes, opts) {
    return this.client._kvBatch(this.name, writes, opts);
  }
}
var Kv = KvStore;

class WrappedKvValue {
  version;
  _timeMs;
  _timeDate;
  headers;
  value;
  constructor(entry) {
    this.version = entry.version;
    this._timeMs = entry instanceof DecodedKvEntry ? entry._timeMs : entry.time.getTime();
    this.headers = entry.headers;
    this.value = entry.value;
  }
  get time() {
    return this._timeDate ??= new Date(this._timeMs);
  }
  static {
    const desc = Object.getOwnPropertyDescriptor(WrappedKvValue.prototype, "time");
    if (desc)
      Object.defineProperty(WrappedKvValue.prototype, "time", { ...desc, enumerable: true });
  }
  text() {
    return text2.decode(this.value);
  }
  json() {
    return JSON.parse(text2.decode(this.value));
  }
}
function wrapKvEntry(entry) {
  return new WrappedKvValue(entry);
}
function dispatchSearchChunk(id, flags, body, pending) {
  const w = pending.get(id);
  if (!w)
    return;
  if (!w.chunks)
    w.chunks = [];
  w.chunks.push(body);
  if ((flags & SEARCH_CHUNK_FINAL) !== 0) {
    pending.delete(id);
    const parts = w.chunks;
    if (parts.length === 1) {
      w.resolve(parts[0]);
    } else {
      let total = 0;
      for (const p of parts)
        total += p.length;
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
function parseReadReplicas(v) {
  if (v === "all")
    return "all";
  if (typeof v === "number" && Number.isFinite(v))
    return v;
  if (typeof v === "string") {
    if (v.toLowerCase() === "all")
      return "all";
    const n = Number(v);
    if (Number.isFinite(n))
      return n;
  }
  return null;
}
function parseTolerance(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function parseApplied(v) {
  return v === "created" || v === "updated" || v === "unchanged" ? v : "unchanged";
}
function parseKvInfo(raw) {
  return {
    name: String(raw.name ?? ""),
    tier: raw.tier === "memory" ? "memory" : "durable",
    tolerance: parseTolerance(raw.tolerance),
    readReplicas: parseReadReplicas(raw.readReplicas),
    ttlSecs: Number(raw.ttlSecs ?? 0),
    maxBytes: Number(raw.maxBytes ?? 0),
    whenFull: raw.whenFull === "evict" ? "evict" : "reject",
    publishTo: typeof raw.publishTo === "string" && raw.publishTo.length > 0 ? raw.publishTo : null,
    createdAt: parseTimestamp(raw.createdAt),
    createdBy: String(raw.createdBy ?? "")
  };
}
function serializeRateLimit(limit) {
  const out = {
    max: Math.max(0, Math.trunc(limit.max)),
    perMs: Math.max(0, Math.trunc(limit.perMs))
  };
  if (limit.burst !== undefined)
    out.burst = Math.max(0, Math.trunc(limit.burst));
  return out;
}
function serializeQueueControls(controls) {
  const out = {};
  if (controls.paused !== undefined)
    out.paused = Boolean(controls.paused);
  if (controls.rateLimit !== undefined) {
    out.rateLimit = controls.rateLimit === null ? null : serializeRateLimit(controls.rateLimit);
  }
  if (controls.maxInFlight !== undefined)
    out.maxInFlight = Math.max(0, Math.trunc(controls.maxInFlight));
  return out;
}
function parseRateLimit(raw) {
  if (!raw || typeof raw !== "object")
    return null;
  const r = raw;
  const max = Number(r.max ?? 0);
  const perMs = Number(r.perMs ?? 0);
  if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(perMs) || perMs <= 0)
    return null;
  const burst = Number(r.burst ?? 0);
  return Number.isFinite(burst) && burst > 0 ? { max, perMs, burst } : { max, perMs };
}
function parseConsumerInfo(raw) {
  const oldestRaw = raw.oldestLeased;
  const oldestLeased = oldestRaw === null || oldestRaw === undefined ? null : Number(oldestRaw);
  return {
    name: String(raw.name ?? ""),
    filter: typeof raw.filter === "string" ? raw.filter : "",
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
    lastActiveAt: parseOptTimestamp(raw.lastActiveAt)
  };
}
function parseConsumerControlsReply(raw) {
  if (raw.found === false || raw.consumer === null)
    return null;
  if (raw.consumer && typeof raw.consumer === "object") {
    return parseConsumerInfo(raw.consumer);
  }
  if (typeof raw.name === "string")
    return parseConsumerInfo(raw);
  return null;
}
function parseQueueHealth(raw) {
  return typeof raw === "string" && raw.length > 0 ? raw : "in_sync";
}
function wrapPeekedMessage(m) {
  const header = (name) => {
    const lower = name.toLowerCase();
    return m.headers.find(([n]) => n.toLowerCase() === lower)?.[1];
  };
  const headersOf = (name) => {
    const lower = name.toLowerCase();
    const out = [];
    for (const [k, v] of m.headers) {
      if (k.toLowerCase() === lower)
        out.push(v);
    }
    return out;
  };
  return {
    ...m,
    text: () => text2.decode(m.payload),
    json: () => JSON.parse(text2.decode(m.payload)),
    header,
    headersOf,
    get contentType() {
      return header("content-type");
    },
    deadLetter: () => parseDeadLetterHeaders(m.headers)
  };
}
function parseQueueInfo(raw) {
  return {
    name: String(raw.name ?? ""),
    subjects: Array.isArray(raw.subjects) ? raw.subjects.map(String) : [],
    tier: raw.tier === "memory" ? "memory" : "durable",
    tolerance: parseTolerance(raw.tolerance),
    maxBytes: Number(raw.maxBytes ?? 0),
    maxAgeSecs: Number(raw.maxAgeSecs ?? 0),
    ackWaitSecs: Number(raw.ackWaitSecs ?? 30),
    latestPerSubject: Boolean(raw.latestPerSubject),
    maxDeliveries: Number(raw.maxDeliveries ?? 0),
    deadLetterSubject: typeof raw.deadLetterSubject === "string" ? raw.deadLetterSubject : "",
    createdAt: parseTimestamp(raw.createdAt),
    createdBy: String(raw.createdBy ?? ""),
    health: parseQueueHealth(raw.health),
    statsAvailable: typeof raw.statsAvailable === "boolean" ? raw.statsAvailable : raw.messages !== undefined,
    messages: Number(raw.messages ?? 0),
    bytes: Number(raw.bytes ?? 0),
    first: Number(raw.first ?? 0),
    last: Number(raw.last ?? 0),
    paused: Boolean(raw.paused),
    rateLimit: parseRateLimit(raw.rateLimit),
    maxInFlight: Number(raw.maxInFlight ?? 0),
    consumers: Array.isArray(raw.consumers) ? raw.consumers.filter((c) => Boolean(c && typeof c === "object")).map(parseConsumerInfo) : []
  };
}
function parseDatabaseInfo(raw) {
  const info = {
    name: String(raw.name ?? ""),
    tolerance: parseTolerance(raw.tolerance),
    readReplicas: parseReadReplicas(raw.readReplicas),
    backup: typeof raw.backup === "boolean" ? raw.backup : true,
    createdAt: parseTimestamp(raw.createdAt),
    createdBy: String(raw.createdBy ?? "")
  };
  if (raw.views === true)
    info.views = true;
  return info;
}
function parseCatalogInfo(raw) {
  return {
    name: String(raw.name ?? ""),
    tolerance: parseTolerance(raw.tolerance),
    readReplicas: parseReadReplicas(raw.readReplicas),
    createdAt: parseTimestamp(raw.createdAt),
    createdBy: String(raw.createdBy ?? "")
  };
}
function lsnParam(lsn) {
  if (typeof lsn === "bigint") {
    if (lsn < 0n)
      throw new RangeError("lsn must be non-negative");
    return Number(lsn);
  }
  return lsn;
}
function serializeWaitOutbox(opts) {
  const body = {};
  if (opts?.lsn !== undefined)
    body.lsn = lsnParam(opts.lsn);
  if (opts?.target !== undefined)
    body.target = opts.target;
  if (opts?.follow !== undefined)
    body.follow = Boolean(opts.follow);
  if (opts?.timeoutMs !== undefined)
    body.timeoutMs = opts.timeoutMs;
  return JSON.stringify(body);
}
function serializeWaitSync(opts) {
  const body = {};
  if (opts?.lsn !== undefined)
    body.lsn = lsnParam(opts.lsn);
  if (opts?.follow !== undefined)
    body.follow = Boolean(opts.follow);
  if (opts?.timeoutMs !== undefined)
    body.timeoutMs = opts.timeoutMs;
  return JSON.stringify(body);
}
function parseOutboxLane(raw) {
  const lane = {
    kind: String(raw.kind ?? ""),
    target: String(raw.target ?? ""),
    inFlight: Number(raw.inFlight ?? 0),
    retrying: Number(raw.retrying ?? 0),
    pending: Boolean(raw.pending),
    waitingS: Number(raw.waitingS ?? 0),
    delivered: Number(raw.delivered ?? 0),
    dropped: Number(raw.dropped ?? 0),
    lastLsn: Number(raw.lastLsn ?? 0),
    lastError: String(raw.lastError ?? ""),
    lastDropError: String(raw.lastDropError ?? "")
  };
  if (typeof raw.targetDb === "string")
    lane.targetDb = raw.targetDb;
  if (typeof raw.targetSync === "string")
    lane.targetSync = raw.targetSync;
  if (typeof raw.lastRemoteLsn === "number")
    lane.lastRemoteLsn = raw.lastRemoteLsn;
  return lane;
}
function parseOutboxDrop(raw) {
  const d = {
    lsn: Number(raw.lsn ?? 0),
    lane: String(raw.lane ?? ""),
    error: String(raw.error ?? ""),
    at: parseTimestamp(raw.at)
  };
  if (typeof raw.docId === "string")
    d.docId = raw.docId;
  return d;
}
function parseOutboxStatus(raw) {
  const out = {
    database: String(raw.database ?? ""),
    lsn: Number(raw.lsn ?? 0),
    pending: Number(raw.pending ?? 0),
    waiting: Number(raw.waiting ?? 0),
    waitingS: Number(raw.waitingS ?? 0),
    scannedLsn: Number(raw.scannedLsn ?? 0),
    drainedLsn: Number(raw.drainedLsn ?? 0),
    dropped: Number(raw.dropped ?? 0),
    lanes: Array.isArray(raw.lanes) ? raw.lanes.map((x) => parseOutboxLane(x ?? {})) : [],
    recentDrops: Array.isArray(raw.recentDrops) ? raw.recentDrops.map((x) => parseOutboxDrop(x ?? {})) : []
  };
  if (typeof raw.oldestPendingLsn === "number")
    out.oldestPendingLsn = raw.oldestPendingLsn;
  if (typeof raw.error === "string")
    out.error = raw.error;
  if (typeof raw.dropError === "string")
    out.dropError = raw.dropError;
  return out;
}
function parseFollowedOutbox(raw) {
  const f = {
    database: String(raw.database ?? ""),
    reached: Boolean(raw.reached),
    timedOut: Boolean(raw.timedOut),
    lsn: Number(raw.lsn ?? 0),
    targetLsn: Number(raw.targetLsn ?? 0),
    drainedLsn: Number(raw.drainedLsn ?? 0),
    pending: Number(raw.pending ?? 0),
    dropped: Number(raw.dropped ?? 0)
  };
  if (typeof raw.error === "string")
    f.error = raw.error;
  return f;
}
function parseWaitOutboxResult(raw) {
  const res = {
    reached: Boolean(raw.reached),
    timedOut: Boolean(raw.timedOut),
    lsn: Number(raw.lsn ?? 0),
    targetLsn: Number(raw.targetLsn ?? 0),
    drainedLsn: Number(raw.drainedLsn ?? 0),
    pending: Number(raw.pending ?? 0),
    dropped: Number(raw.dropped ?? 0),
    followed: Array.isArray(raw.followed) ? raw.followed.map((x) => parseFollowedOutbox(x ?? {})) : []
  };
  if (typeof raw.error === "string")
    res.error = raw.error;
  return res;
}
function parseSyncStatus(raw) {
  const deps = Array.isArray(raw.deps) ? raw.deps.map((d) => {
    const o = d ?? {};
    return { table: String(o.table ?? ""), via: String(o.via ?? "") };
  }) : [];
  const columns = Array.isArray(raw.columns) ? raw.columns.map((c) => {
    const o = c ?? {};
    const col = {
      name: String(o.name ?? ""),
      type: String(o.type ?? ""),
      nullable: typeof o.nullable === "boolean" ? o.nullable : true
    };
    if (typeof o.typeOverride === "string")
      col.typeOverride = o.typeOverride;
    return col;
  }) : [];
  const diagnostics = Array.isArray(raw.diagnostics) ? raw.diagnostics.map((d) => {
    const o = d ?? {};
    const diag = {
      level: String(o.level ?? ""),
      code: String(o.code ?? ""),
      message: String(o.message ?? "")
    };
    if (typeof o.field === "string")
      diag.field = o.field;
    return diag;
  }) : [];
  const status = {
    name: String(raw.name ?? ""),
    targetKind: String(raw.targetKind ?? ""),
    target: String(raw.target ?? ""),
    rootTable: String(raw.rootTable ?? ""),
    alias: String(raw.alias ?? ""),
    deps,
    columns,
    trackedRoots: Number(raw.trackedRoots ?? 0),
    trackedDocuments: Number(raw.trackedDocuments ?? 0),
    diagnostics,
    ok: Boolean(raw.ok)
  };
  if (typeof raw.catalog === "string")
    status.catalog = raw.catalog;
  if (typeof raw.collection === "string")
    status.collection = raw.collection;
  if (typeof raw.filter === "string")
    status.filter = raw.filter;
  if (raw.lane && typeof raw.lane === "object") {
    status.lane = parseOutboxLane(raw.lane);
  }
  if (raw.targetStatus && typeof raw.targetStatus === "object") {
    const ts = raw.targetStatus;
    status.targetStatus = {
      exists: Boolean(ts.exists),
      health: String(ts.health ?? ""),
      documents: Number(ts.documents ?? 0),
      schemaVersion: Number(ts.schemaVersion ?? 0),
      reindexing: Boolean(ts.reindexing),
      unfitDocuments: Number(ts.unfitDocuments ?? 0)
    };
  }
  return status;
}
function parseSyncsStatus(raw) {
  const arr = Array.isArray(raw.syncs) ? raw.syncs : [];
  return {
    database: String(raw.database ?? ""),
    lsn: Number(raw.lsn ?? 0),
    syncs: arr.map((s) => parseSyncStatus(s ?? {}))
  };
}
function extractAnswerError(answer) {
  const raw = answer.text();
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed?.error === "string" && parsed.error.length > 0)
      return parsed.error;
  } catch {}
  return raw || `HTTP ${answer.status}`;
}
function lockAcquireOp(name, opts, session = 0n) {
  const common = {
    op: "acquire",
    name,
    leaseMs: Math.max(1, Math.round(opts.leaseMs ?? 15000)),
    waitMs: Math.max(0, Math.round(opts.waitMs ?? 0)),
    owner: opts.owner ?? "",
    session
  };
  if (opts.mode === "read") {
    if (opts.maxWriters !== undefined)
      throw new TypeError("maxWriters is for write locks, not read locks");
    return { ...common, write: false };
  }
  const maxWriters = opts.maxWriters ?? 1;
  if (!Number.isInteger(maxWriters) || maxWriters < 1 || maxWriters > 1e4) {
    throw new RangeError("maxWriters is an integer from 1 to 10000");
  }
  return { ...common, write: true, maxWriters };
}
function serializeSchedule(spec) {
  const body = { subject: spec.subject };
  if (spec.everyMs !== undefined)
    body.everyMs = spec.everyMs;
  if (spec.cron !== undefined)
    body.cron = spec.cron;
  if (spec.timezone !== undefined)
    body.timezone = spec.timezone;
  if (spec.missed !== undefined)
    body.missed = spec.missed;
  if (spec.headers !== undefined)
    body.headers = Array.isArray(spec.headers) ? spec.headers : Object.entries(spec.headers);
  if (spec.payload !== undefined) {
    if (typeof spec.payload === "string")
      body.payload = spec.payload;
    else
      body.payloadBase64 = Buffer.from(spec.payload).toString("base64");
  }
  if (spec.paused !== undefined)
    body.paused = spec.paused;
  return body;
}
function parseScheduleInfo(raw) {
  const missed = raw.missed === "latest" || raw.missed === "all" ? raw.missed : "skip";
  return {
    name: String(raw.name ?? ""),
    subject: String(raw.subject ?? ""),
    everyMs: Number(raw.everyMs ?? 0),
    cron: String(raw.cron ?? ""),
    timezone: String(raw.timezone ?? ""),
    missed,
    paused: Boolean(raw.paused),
    nextAt: parseOptTimestamp(raw.nextAt),
    fired: Number(raw.fired ?? 0),
    missedTicks: Number(raw.missedTicks ?? 0),
    lastFiredAt: parseOptTimestamp(raw.lastFiredAt),
    lastError: typeof raw.lastError === "string" ? raw.lastError : null,
    createdAt: parseTimestamp(raw.createdAt),
    createdBy: String(raw.createdBy ?? "")
  };
}
var utf82 = new TextEncoder;
var text2 = new TextDecoder;
var EMPTY_BYTES = new Uint8Array(0);
var EMPTY_HEADERS = [];

class SocketSqlStream {
  decoder = new SqlChunkDecoder;
  current = null;
  queue = [];
  head = 0;
  waiter = null;
  finished = false;
  err = null;
  _session;
  _lsn;
  onCancel;
  constructor(onCancel) {
    this.onCancel = onCancel;
  }
  get session() {
    return this._session;
  }
  get lsn() {
    return this._lsn;
  }
  pushBatch(batch) {
    if (this.finished)
      return;
    if (this.waiter) {
      const w = this.waiter;
      this.waiter = null;
      w.resolve({ value: batch, done: false });
      return;
    }
    this.queue.push(batch);
  }
  finish(session, lsn) {
    if (this.finished)
      return;
    this.finished = true;
    this._session = session;
    this._lsn = lsn;
    if (this.waiter) {
      const w = this.waiter;
      this.waiter = null;
      w.resolve({ value: undefined, done: true });
    }
  }
  fail(err) {
    if (this.finished)
      return;
    this.finished = true;
    this.err = err;
    if (this.waiter) {
      const w = this.waiter;
      this.waiter = null;
      w.reject(err);
    }
  }
  cancel() {
    if (this.finished)
      return;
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
  next() {
    if (this.head < this.queue.length) {
      const batch = this.queue[this.head++];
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
    if (this.finished)
      return Promise.resolve({ value: undefined, done: true });
    return new Promise((resolve, reject) => {
      this.waiter = { resolve, reject };
    });
  }
  [Symbol.asyncIterator]() {
    return {
      next: () => this.next(),
      return: () => {
        this.cancel();
        return Promise.resolve({ value: undefined, done: true });
      },
      throw: (e) => {
        this.cancel();
        return Promise.reject(e);
      }
    };
  }
}
function dispatchSqlResp(id, status, body, sqls, sqlStreams) {
  const w = sqls.get(id);
  if (w) {
    sqls.delete(id);
    try {
      const answer = decodeSqlAnswer(status, body);
      if (answer.ok) {
        const out = { results: answer.results };
        if (answer.session !== undefined)
          out.session = answer.session;
        if (answer.lsn !== undefined)
          out.lsn = answer.lsn;
        w.resolve(out);
      } else
        w.reject(new SqlError(answer.message, answer.code, answer.status, answer.session));
    } catch (e) {
      w.reject(e);
    }
    return;
  }
  const s = sqlStreams.get(id);
  if (s) {
    sqlStreams.delete(id);
    try {
      const answer = decodeSqlAnswer(status, body);
      if (answer.ok) {
        for (let i = 0;i < answer.results.length; i++) {
          const r = answer.results[i];
          if (r.rows.length > 0) {
            s.pushBatch({
              resultIndex: i,
              columns: r.columns,
              rows: r.rows,
              tag: r.tag,
              rowsAffected: r.rowsAffected
            });
          }
        }
        s.finish(answer.session, answer.lsn);
      } else {
        s.fail(new SqlError(answer.message, answer.code, answer.status, answer.session));
      }
    } catch (e) {
      s.fail(e);
    }
  }
}
function dispatchSqlChunk(id, kind, body, sqls, sqlStreams) {
  const w = sqls.get(id);
  if (w) {
    let builder = w.builder;
    if (!builder) {
      builder = new SqlAnswerBuilder;
      w.builder = builder;
    }
    let answer;
    try {
      answer = builder.push(kind, body);
    } catch (e) {
      sqls.delete(id);
      w.reject(e);
      return;
    }
    if (answer !== null) {
      sqls.delete(id);
      if (answer.ok) {
        const out = { results: answer.results };
        if (answer.session !== undefined)
          out.session = answer.session;
        if (answer.lsn !== undefined)
          out.lsn = answer.lsn;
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
      s.fail(e);
      return;
    }
    if (ev === null)
      return;
    switch (ev.type) {
      case "head":
        s.current = {
          resultIndex: ev.resultIndex,
          tag: ev.tag,
          rowsAffected: ev.rowsAffected,
          columns: ev.columns
        };
        break;
      case "rows": {
        const meta = s.current;
        if (!meta) {
          sqlStreams.delete(id);
          s.fail(new Error("SQL rows without result header"));
          return;
        }
        s.pushBatch({
          resultIndex: ev.resultIndex,
          columns: meta.columns,
          rows: ev.rows,
          tag: meta.tag,
          rowsAffected: meta.rowsAffected
        });
        break;
      }
      case "done":
        sqlStreams.delete(id);
        s.finish(ev.session, ev.lsn);
        break;
      case "error":
        sqlStreams.delete(id);
        s.fail(new SqlError(ev.message, ev.code, ev.status, ev.session));
        break;
    }
  }
}

class PeerConn {
  node;
  maxPayload;
  protocolVersion;
  socket;
  closed = false;
  nextId = 1;
  searches = new Map;
  sqls = new Map;
  sqlStreams = new Map;
  locks = new Map;
  kvs = new Map;
  queues = new Map;
  constructor(session, onRoutes, onClose) {
    this.node = session.connected.node;
    this.maxPayload = session.connected.maxPayload;
    this.protocolVersion = session.connected.version;
    this.socket = session.socket;
    const handle = (frame) => {
      switch (frame.type) {
        case "search": {
          const w = this.searches.get(frame.id);
          this.searches.delete(frame.id);
          w?.resolve(frame.body);
          break;
        }
        case "search_chunk":
          dispatchSearchChunk(frame.id, frame.flags, frame.body, this.searches);
          break;
        case "sql":
          dispatchSqlResp(frame.id, frame.status, frame.body, this.sqls, this.sqlStreams);
          break;
        case "sql_chunk":
          dispatchSqlChunk(frame.id, frame.kind, frame.body, this.sqls, this.sqlStreams);
          break;
        case "lock": {
          const w = this.locks.get(frame.id);
          this.locks.delete(frame.id);
          w?.resolve(frame.reply);
          break;
        }
        case "kv": {
          const w = this.kvs.get(frame.id);
          this.kvs.delete(frame.id);
          w?.resolve(frame.reply);
          break;
        }
        case "queue": {
          const w = this.queues.get(frame.id);
          this.queues.delete(frame.id);
          w?.resolve(frame.reply);
          break;
        }
        case "routes":
          onRoutes(frame.epoch, frame.routes);
          break;
        case "ping":
          if (!this.closed)
            this.socket.write(PONG);
          break;
        case "err":
          if (frame.code !== ERR_PERMISSION && frame.code !== ERR_SUBJECT)
            this.socket.destroy();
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
    this.socket.on("data", (chunk) => {
      try {
        for (const raw of session.splitter.push(chunk))
          handle(decode(raw));
      } catch {
        this.socket.destroy();
      }
    });
    this.socket.on("error", () => {});
    this.socket.on("close", () => {
      if (this.closed)
        return;
      this.closed = true;
      const err = new InFlightDisconnectError("peer disconnected");
      for (const w of this.searches.values())
        w.reject(err);
      this.searches.clear();
      for (const w of this.sqls.values())
        w.reject(err);
      this.sqls.clear();
      for (const s of this.sqlStreams.values())
        s.fail(err);
      this.sqlStreams.clear();
      for (const w of this.locks.values())
        w.reject(err);
      this.locks.clear();
      for (const w of this.kvs.values())
        w.reject(err);
      this.kvs.clear();
      for (const w of this.queues.values())
        w.reject(err);
      this.queues.clear();
      onClose();
    });
  }
  get isOpen() {
    return !this.closed;
  }
  searchOp(bytes) {
    if (this.closed)
      return Promise.reject(new ClosedError("peer disconnected"));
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
  sql(database, sql, params, session, stale = false, minLsn) {
    if (this.closed)
      return Promise.reject(new ClosedError("peer disconnected"));
    const id = this.nextId++;
    let frame;
    try {
      frame = encodeSql(id, database, sql, params, session, stale, minLsn);
    } catch (e) {
      return Promise.reject(e);
    }
    if (frame.length - 4 > this.maxPayload)
      return Promise.reject(new RangeError(`request larger than ${this.maxPayload} bytes`));
    return new Promise((resolve, reject) => {
      this.sqls.set(id, { resolve, reject });
      this.socket.write(frame);
    });
  }
  sqlStream(database, sql, params, session, stale = false, minLsn) {
    if (this.closed) {
      const s = new SocketSqlStream(null);
      s.fail(new ClosedError("peer disconnected"));
      return s;
    }
    const id = this.nextId++;
    let frame;
    try {
      frame = encodeSql(id, database, sql, params, session, stale, minLsn);
    } catch (e) {
      const s = new SocketSqlStream(null);
      s.fail(e);
      return s;
    }
    if (frame.length - 4 > this.maxPayload) {
      const s = new SocketSqlStream(null);
      s.fail(new RangeError(`request larger than ${this.maxPayload} bytes`));
      return s;
    }
    const stream = new SocketSqlStream(() => {
      this.sqlStreams.delete(id);
      if (!this.closed)
        this.socket.write(encodeSqlCancel(id));
    });
    this.sqlStreams.set(id, stream);
    this.socket.write(frame);
    return stream;
  }
  lock(op) {
    if (this.closed)
      return Promise.reject(new ClosedError("peer disconnected"));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.locks.set(id, { resolve, reject });
      this.socket.write(encodeLock(id, op));
    });
  }
  kv(name, op) {
    if (this.closed)
      return Promise.reject(new ClosedError("peer disconnected"));
    const id = this.nextId++;
    let frame;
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
  queue(name, op) {
    if (this.closed)
      return Promise.reject(new ClosedError("peer disconnected"));
    const id = this.nextId++;
    let frame;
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
    if (this.closed)
      return;
    this.closed = true;
    this.socket.destroy();
  }
}
function parseAddr(addr) {
  const trimmed = addr.trim();
  let host;
  let portStr;
  if (trimmed.startsWith("[")) {
    const close = trimmed.indexOf("]");
    if (close < 0 || trimmed[close + 1] !== ":") {
      throw new UnreachableError(`invalid address '${addr}'`);
    }
    host = trimmed.slice(1, close);
    portStr = trimmed.slice(close + 2);
  } else {
    const at = trimmed.lastIndexOf(":");
    if (at <= 0)
      throw new UnreachableError(`invalid address '${addr}'`);
    host = trimmed.slice(0, at);
    portStr = trimmed.slice(at + 1);
  }
  const port = Number(portStr);
  if (!host || !Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new UnreachableError(`invalid address '${addr}'`);
  }
  return { host, port };
}

class WrappedDeliveredMessage {
  seq;
  deliveries;
  subject;
  reply;
  headers;
  payload;
  raw;
  sender;
  constructor(raw, sender) {
    this.raw = raw;
    this.sender = sender;
    this.seq = raw.seq;
    this.deliveries = raw.deliveries;
    this.subject = raw.subject;
    if (raw.reply !== undefined)
      this.reply = raw.reply;
    this.headers = raw.headers;
    this.payload = raw.payload;
  }
  get time() {
    return this.raw.time;
  }
  text() {
    return text2.decode(this.payload);
  }
  header(name) {
    const lower = name.toLowerCase();
    return this.headers.find(([n]) => n.toLowerCase() === lower)?.[1];
  }
  respond(answer = EMPTY_BYTES, opts) {
    if (!this.reply)
      return false;
    this.sender(this.reply, answer, opts);
    return true;
  }
  deadLetter() {
    return parseDeadLetterHeaders(this.headers);
  }
  static {
    const desc = Object.getOwnPropertyDescriptor(WrappedDeliveredMessage.prototype, "time");
    if (desc)
      Object.defineProperty(WrappedDeliveredMessage.prototype, "time", { ...desc, enumerable: true });
  }
}
function connectOrder(seeds, nodes, pinned, lastGood) {
  const groups = [];
  if (pinned) {
    groups.push([...seeds]);
  } else {
    for (const n of nodes)
      groups.push(n.addrs);
    const listed = new Set(groups.flat());
    for (const s of seeds)
      if (!listed.has(s))
        groups.push([s]);
    for (let i = groups.length - 1;i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [groups[i], groups[j]] = [groups[j], groups[i]];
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

class Client {
  opts;
  socket = null;
  closed = false;
  nextSid = 1;
  subs = new Map;
  flushes = [];
  pending = [];
  known = [];
  lastGood = null;
  peerGood = new Map;
  routes = new Map;
  peers = new Map;
  dialing = new Map;
  lastError = null;
  inbox = null;
  nextReply = 1;
  replies = new Map;
  nextSearch = 1;
  locks = new Map;
  timers = new Map;
  kvs = new Map;
  queues = new Map;
  searches = new Map;
  admins = new Map;
  sqls = new Map;
  sqlStreams = new Map;
  cluster = "";
  node = "";
  role = "read_only";
  maxPayload = 4 * 1024 * 1024;
  protocolVersion = VERSION;
  constructor(opts) {
    this.opts = opts;
  }
  static async connect(opts) {
    if (!opts.seeds?.length)
      throw new Error("no seed nodes given");
    const split = splitPin(opts.seeds);
    const pin = opts.pin ?? split.pin;
    if (!pin)
      throw new Error(NO_PIN);
    if (!split.seeds.length)
      throw new Error("no seed nodes given");
    const client = new Client({ ...opts, seeds: split.seeds, pin });
    client.attach(await client.establish());
    return client;
  }
  get nodes() {
    return [...this.known];
  }
  get currentRoutes() {
    return [...this.routes.values()].map((e) => e.route);
  }
  kvStore(name) {
    return new KvStore(this, name);
  }
  kv(name) {
    return this.kvStore(name);
  }
  kvBatch(items, opts) {
    return this._kvBatch(items[0]?.kv ?? "", items, opts);
  }
  async _kvBatch(store, items, opts) {
    if (items.length === 0)
      throw new KvError("a batch has 1 to 1000 writes", 6);
    const wireItems = items.map((item) => {
      const key = typeof item.key === "string" ? utf82.encode(item.key) : item.key;
      const value = item.value === undefined || item.value === null ? null : typeof item.value === "string" ? utf82.encode(item.value) : item.value;
      const h = item.headers;
      const headers = !h ? EMPTY_HEADERS : Array.isArray(h) ? h : Object.entries(h);
      return { kv: item.kv ?? store, key, headers, value, expect: item.expect, ttl: wholeSecs("ttlSecs", item.ttlSecs) };
    });
    const reply = await this.kvRequest(store, { op: "batch", items: wireItems, sync: opts?.sync }, false);
    if (reply.kind !== "versions")
      throw new KvError("unexpected reply", 0);
    return reply.versions;
  }
  consumer(queue, name) {
    return this.queue(queue).consumer(name);
  }
  async publishStored(subject, payload = EMPTY_BYTES, opts) {
    if (this.closed)
      throw new ClosedError("the client is closed");
    const bytes = typeof payload === "string" ? utf82.encode(payload) : payload;
    if (bytes.length > this.maxPayload)
      throw new RangeError(`payload larger than ${this.maxPayload} bytes`);
    const h = opts?.headers;
    const headers = !h ? EMPTY_HEADERS : Array.isArray(h) ? h : Object.entries(h);
    const reply = await this.queueRequest("", {
      op: "publish",
      subject,
      reply: opts?.reply,
      msgId: opts?.msgId,
      headers,
      payload: bytes,
      sync: opts?.sync
    }, Boolean(opts?.msgId));
    if (reply.kind !== "stored")
      throw new QueueError("unexpected reply", 0);
    return { queues: reply.queues, reached: reply.reached };
  }
  wrapDelivered(m) {
    return new WrappedDeliveredMessage(m, (subject, answer, opts) => this.publish(subject, answer, opts));
  }
  takeError() {
    const e = this.lastError;
    this.lastError = null;
    return e;
  }
  applyRoutes(_epoch, routes) {
    const prev = this.routes;
    const next = new Map;
    for (const r of routes) {
      const key = `${r.component}:${r.name}`;
      next.set(key, { route: r, rr: prev.get(key)?.rr ?? 0 });
    }
    this.routes = next;
  }
  routeTarget(component, name, preferReader) {
    const entry = this.routes.get(`${component}:${name}`);
    if (!entry)
      return null;
    const r = entry.route;
    if (!preferReader)
      return r.leader || null;
    const pool = r.readers.length > 0 ? r.readers : r.leader ? [r.leader] : [];
    if (pool.length === 0)
      return null;
    const idx = (entry.rr++ >>> 0) % pool.length;
    return pool[idx] ?? null;
  }
  async peerFor(nodeName) {
    if (!nodeName || nodeName === this.node || this.closed)
      return null;
    const existing = this.peers.get(nodeName);
    if (existing?.isOpen)
      return existing;
    const inflight = this.dialing.get(nodeName);
    if (inflight)
      return inflight;
    const node = this.known.find((n) => n.name === nodeName);
    if (!node || node.addrs.length === 0)
      return null;
    const p = (async () => {
      try {
        const session = await this.handshakeFirst(connectOrder(node.addrs, [], true, this.peerGood.get(nodeName) ?? null), (a) => this.peerGood.set(nodeName, a));
        if (this.closed) {
          session.socket.destroy();
          return null;
        }
        const conn = new PeerConn(session, (epoch, routes) => this.applyRoutes(epoch, routes), () => {
          if (this.peers.get(nodeName) === conn)
            this.peers.delete(nodeName);
        });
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
  publish(subject, payload = EMPTY_BYTES, opts) {
    if (this.closed)
      throw new ClosedError("the client is closed");
    const bytes = typeof payload === "string" ? utf82.encode(payload) : payload;
    if (bytes.length > this.maxPayload)
      throw new RangeError(`payload larger than ${this.maxPayload} bytes`);
    const h = opts?.headers;
    const headers = !h ? EMPTY_HEADERS : Array.isArray(h) ? h : Object.entries(h);
    this.send(encodePub(subject, bytes, headers, opts?.reply ?? ""));
  }
  request(subject, payload = EMPTY_BYTES, opts) {
    if (this.closed)
      return Promise.reject(new ClosedError("the client is closed"));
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
        reject(new TimeoutError("no reply in time"));
      }, opts?.timeoutMs ?? 5000);
      const done = () => {
        clearTimeout(timer);
        this.replies.delete(token);
      };
      this.replies.set(token, {
        resolve: (msg) => {
          done();
          if (msg.payload.byteLength === 0 && msg.header(STATUS_HEADER) === STATUS_NO_RESPONDERS) {
            reject(new NoRespondersError("no responders: nobody receives this subject"));
            return;
          }
          resolve(msg);
        },
        reject: (e) => (done(), reject(e))
      });
      try {
        this.publish(subject, payload, { headers: opts?.headers, reply: `${this.inbox}.${token}` });
      } catch (e) {
        done();
        reject(e);
      }
    });
  }
  async requestStored(subject, payload = EMPTY_BYTES, opts) {
    if (this.closed)
      throw new ClosedError("the client is closed");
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
    const replyPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.replies.delete(token);
        reject(new TimeoutError("no reply in time"));
      }, opts?.timeoutMs ?? 5000);
      done = () => {
        clearTimeout(timer);
        this.replies.delete(token);
      };
      this.replies.set(token, {
        resolve: (msg) => {
          done();
          if (msg.payload.byteLength === 0 && msg.header(STATUS_HEADER) === STATUS_NO_RESPONDERS) {
            reject(new NoRespondersError("no responders: nobody receives this subject"));
            return;
          }
          resolve(msg);
        },
        reject: (e) => (done(), reject(e))
      });
    });
    replyPromise.catch(() => {});
    let res;
    try {
      res = await this.publishStored(subject, payload, {
        headers: opts?.headers,
        reply: `${this.inbox}.${token}`,
        msgId: opts?.msgId,
        sync: opts?.sync
      });
    } catch (e) {
      done();
      throw e;
    }
    if (res.queues === 0 && res.reached === 0) {
      done();
      throw new NoRespondersError("no responders: nobody receives this subject");
    }
    return replyPromise;
  }
  async sendSearchOp(catalog, opBytes, isRead, repeatable, retryMs = 8000) {
    if (this.closed)
      throw new ClosedError("the client is closed");
    const deadline = nowMs() + retryMs;
    let wait = 50;
    for (;; ) {
      if (this.closed)
        throw new ClosedError("the client is closed");
      let retryErr = null;
      try {
        const target = catalog ? this.routeTarget(ROUTE_SEARCH, catalog, isRead) : null;
        const peer = target ? await this.peerFor(target) : null;
        let replyBytes;
        if (peer) {
          try {
            replyBytes = await peer.searchOp(opBytes);
          } catch (e) {
            if (e instanceof InFlightDisconnectError && !repeatable)
              throw new UnknownError("disconnected");
            if (!(e instanceof ClosedError) || this.closed)
              throw e;
            replyBytes = await this.sendPrimarySearchOp(opBytes);
          }
        } else {
          replyBytes = await this.sendPrimarySearchOp(opBytes);
        }
        const reply = decodeSearchReply(replyBytes);
        if (reply.kind === "error") {
          const err = new SearchError(reply.error.code, reply.error.message, true);
          if (reply.error.code !== SEARCH_UNAVAILABLE)
            throw err;
          retryErr = err;
        } else {
          return reply;
        }
      } catch (e) {
        if (e instanceof InFlightDisconnectError && !repeatable)
          throw new UnknownError("disconnected");
        if (e instanceof ClosedError && !this.closed && repeatable) {
          retryErr = e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
        } else {
          throw e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
        }
      }
      if (this.closed || nowMs() + wait > deadline) {
        throw retryErr ?? new ClosedError("disconnected");
      }
      await new Promise((r) => setTimeout(r, wait));
      wait = Math.min(wait * 2, 500);
    }
  }
  sendPrimarySearchOp(opBytes) {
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
  catalog(name) {
    return new CatalogHandle(this, name);
  }
  async _listCollections(catalog) {
    const reply = await this.sendSearchOp(catalog, encodeListCollections(catalog), true, true);
    if (reply.kind !== "collections")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.collections;
  }
  async _getCollection(catalog, name) {
    try {
      const reply = await this.sendSearchOp(catalog, encodeGetCollection(catalog, name), true, true);
      if (reply.kind !== "collection")
        throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
      return reply.collection;
    } catch (e) {
      if (e instanceof SearchError && e.notFound)
        return null;
      throw e;
    }
  }
  async _ensureCollection(catalog, name, spec) {
    const reply = await this.sendSearchOp(catalog, encodeEnsureCollection(catalog, name, spec), false, true, 1e4);
    if (reply.kind !== "ensured")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.applied;
  }
  async _diffSchema(catalog, name, spec) {
    const reply = await this.sendSearchOp(catalog, encodeDiffSchema(catalog, name, spec), true, true);
    if (reply.kind !== "schemaDiff")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.diff;
  }
  async _deleteCollection(catalog, name) {
    const reply = await this.sendSearchOp(catalog, encodeDeleteCollection(catalog, name), false, true);
    if (reply.kind !== "deleted")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.deleted;
  }
  async multiSearch(searches) {
    const first = searches[0];
    const singleCatalog = first && !first.namespace && searches.every((s) => !s.namespace && s.catalog === first.catalog) ? first.catalog : "";
    const reply = await this.sendSearchOp(singleCatalog, encodeMultiSearch(searches), true, true);
    if (reply.kind !== "multi_search_result")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.results.map((item) => item.ok ? { ok: true, result: item.result } : { ok: false, error: new SearchError(item.error.code, item.error.message, true) });
  }
  async _createSnapshot(catalog) {
    const reply = await this.sendSearchOp(catalog, encodeCreateSnapshot(catalog), true, true);
    if (reply.kind !== "snapshot")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply;
  }
  async _closeSnapshot(catalog, id) {
    const reply = await this.sendSearchOp(catalog, encodeCloseSnapshot(catalog, id), true, true);
    if (reply.kind !== "deleted")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.deleted;
  }
  async _searchCollection(catalog, collection, query = {}) {
    const reply = await this.sendSearchOp(catalog, encodeSearch2(catalog, collection, query), true, true);
    if (reply.kind !== "search_result")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.result;
  }
  async _getDoc(catalog, collection, id) {
    const reply = await this.sendSearchOp(catalog, encodeGetDoc(catalog, collection, id), true, true);
    if (reply.kind !== "doc")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    if (!reply.found)
      return null;
    return JSON.parse(text2.decode(reply.raw));
  }
  async _upsertDoc(catalog, collection, doc) {
    const reply = await this.sendSearchOp(catalog, encodeUpsertDoc(catalog, collection, doc), false, false);
    if (reply.kind !== "doc")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    return JSON.parse(text2.decode(reply.raw));
  }
  async _patchDoc(catalog, collection, id, patch) {
    const reply = await this.sendSearchOp(catalog, encodePatchDoc(catalog, collection, id, patch), false, false);
    if (reply.kind !== "doc")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    return JSON.parse(text2.decode(reply.raw));
  }
  async _deleteDoc(catalog, collection, id) {
    const reply = await this.sendSearchOp(catalog, encodeDeleteDoc(catalog, collection, id), false, true);
    if (reply.kind !== "deleted")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.deleted;
  }
  async _deleteWhere(catalog, collection, opts) {
    const reply = await this.sendSearchOp(catalog, encodeDeleteWhere(catalog, collection, opts), false, false);
    if (reply.kind !== "deleted_count")
      throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
    return reply.numDeleted;
  }
  async _importDocs(catalog, collection, docs) {
    if (docs.length === 0)
      return [];
    const budget = Math.max(64 * 1024, this.maxPayload - 4096);
    const serialized = docs.map((d) => d instanceof Uint8Array ? d : utf82.encode(typeof d === "string" ? d : JSON.stringify(d)));
    const all = [];
    let start = 0;
    while (start < serialized.length) {
      let bytes = 64 + utf82.encode(catalog).length + utf82.encode(collection).length;
      let end = start;
      while (end < serialized.length) {
        const next = serialized[end].byteLength + 8;
        if (end > start && bytes + next > budget)
          break;
        bytes += next;
        end++;
      }
      const reply = await this.sendSearchOp(catalog, encodeImportDocs(catalog, collection, serialized.slice(start, end)), false, false);
      if (reply.kind !== "import_result")
        throw new SearchError(500, `unexpected search reply: ${reply.kind}`);
      for (const item of reply.results)
        all.push(item);
      start = end;
    }
    return all;
  }
  async adminRequest(method, path, body, timeoutMs) {
    const upper = method.toUpperCase();
    const repeatable = upper === "GET" || upper === "HEAD" || upper === "PUT" || upper === "DELETE" || upper === "POST" && (path.endsWith("/describe") || path.endsWith("/wait"));
    const bytes = body === undefined ? EMPTY_BYTES : utf82.encode(typeof body === "string" ? body : JSON.stringify(body));
    const retryMs = timeoutMs !== undefined ? Math.max(1e4, timeoutMs) : 1e4;
    const deadline = nowMs() + retryMs;
    let wait = 50;
    for (;; ) {
      if (this.closed)
        throw new ClosedError("the client is closed");
      let failure;
      try {
        const id = this.nextSearch++;
        const answer = await new Promise((resolve, reject) => {
          this.admins.set(id, { resolve, reject });
          try {
            this.send(encodeAdmin(id, upper, path, bytes));
          } catch (e) {
            this.admins.delete(id);
            reject(e);
          }
        });
        if (answer.status !== 503)
          return answer;
        failure = new ResourceError(answer.status, extractAnswerError(answer));
      } catch (e) {
        if (e instanceof InFlightDisconnectError && !repeatable)
          throw new UnknownError("disconnected");
        if (this.closed || !(e instanceof ClosedError))
          throw e;
        failure = e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
      }
      if (nowMs() + wait > deadline)
        throw failure;
      await new Promise((r) => setTimeout(r, wait));
      wait = Math.min(wait * 2, 500);
    }
  }
  admin() {
    return new NamespaceAdmin(this);
  }
  db(name) {
    return new DatabaseHandle(this, name);
  }
  outboxStatus(database) {
    return this.db(database).outboxStatus();
  }
  syncStatus(database) {
    return this.db(database).syncsStatus();
  }
  syncsStatus(database) {
    return this.db(database).syncsStatus();
  }
  waitOutbox(database, opts) {
    return this.db(database).waitOutbox(opts);
  }
  waitSync(database, sync, opts) {
    return this.db(database).waitSync(sync, opts);
  }
  sql(database, query, values, opts) {
    return this.db(database).sql(query, values, opts);
  }
  sqlStream(database, query, values, opts) {
    return this.db(database).sqlStream(query, values, opts);
  }
  sqlStreamStale(database, query, values, opts) {
    return this.db(database).sqlStreamStale(query, values, opts);
  }
  get namespace() {
    return this.opts.namespace;
  }
  async _ensureKv(name, opts) {
    const payload = {};
    if (opts?.tier !== undefined)
      payload.tier = opts.tier;
    if (opts?.tolerance !== undefined)
      payload.tolerance = opts.tolerance;
    if (opts?.readReplicas !== undefined)
      payload.readReplicas = opts.readReplicas;
    if (opts?.ttlSecs !== undefined)
      payload.ttlSecs = wholeSecs("ttlSecs", opts.ttlSecs);
    if (opts?.maxBytes !== undefined)
      payload.maxBytes = opts.maxBytes;
    if (opts?.whenFull !== undefined)
      payload.whenFull = opts.whenFull;
    if (opts?.publishTo !== undefined)
      payload.publishTo = opts.publishTo;
    const answer = await this.adminRequest("PUT", `/kv-stores/${pathSegment(name)}`, payload);
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    const kvStore = parseKvInfo(data.kvStore ?? {});
    return { applied: parseApplied(data.applied), kvStore, kv: kvStore };
  }
  async listKvStores() {
    const answer = await this.adminRequest("GET", "/kv-stores");
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return (data.kvStores ?? []).map(parseKvInfo);
  }
  listKvs() {
    return this.listKvStores();
  }
  async _deleteKv(name) {
    const answer = await this.adminRequest("DELETE", `/kv-stores/${pathSegment(name)}`);
    if (answer.ok)
      return true;
    if (answer.status === 404)
      return false;
    throw new ResourceError(answer.status, extractAnswerError(answer));
  }
  queue(name) {
    assertQueueSeg("queue", name);
    return new QueueHandle(this, name);
  }
  async _ensureQueue(name, opts) {
    const payload = { subjects: [...opts.subjects] };
    if (opts.tier !== undefined)
      payload.tier = opts.tier;
    if (opts.tolerance !== undefined)
      payload.tolerance = opts.tolerance;
    if (opts.maxBytes !== undefined)
      payload.maxBytes = opts.maxBytes;
    if (opts.maxAgeSecs !== undefined)
      payload.maxAgeSecs = wholeSecs("maxAgeSecs", opts.maxAgeSecs);
    if (opts.ackWaitSecs !== undefined)
      payload.ackWaitSecs = wholeSecs("ackWaitSecs", opts.ackWaitSecs);
    if (opts.latestPerSubject !== undefined)
      payload.latestPerSubject = opts.latestPerSubject;
    if (opts.maxDeliveries !== undefined)
      payload.maxDeliveries = opts.maxDeliveries;
    if (opts.deadLetterSubject !== undefined)
      payload.deadLetterSubject = opts.deadLetterSubject;
    if (opts.paused !== undefined)
      payload.paused = opts.paused;
    if (opts.rateLimit !== undefined) {
      payload.rateLimit = opts.rateLimit === null ? null : serializeRateLimit(opts.rateLimit);
    }
    if (opts.maxInFlight !== undefined)
      payload.maxInFlight = Math.max(0, Math.trunc(opts.maxInFlight));
    const answer = await this.adminRequest("PUT", `/queues/${pathSegment(name)}`, payload);
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return { applied: parseApplied(data.applied), queue: parseQueueInfo(data.queue ?? {}) };
  }
  async getQueue(name) {
    assertQueueSeg("queue", name);
    const answer = await this.adminRequest("GET", `/queues/${pathSegment(name)}`);
    if (answer.status === 404)
      return null;
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return parseQueueInfo(data.queue ?? data);
  }
  async listQueues() {
    const answer = await this.adminRequest("GET", "/queues");
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return (data.queues ?? []).map(parseQueueInfo);
  }
  async _deleteQueue(name) {
    const answer = await this.adminRequest("DELETE", `/queues/${pathSegment(name)}`);
    if (answer.ok)
      return true;
    if (answer.status === 404)
      return false;
    throw new ResourceError(answer.status, extractAnswerError(answer));
  }
  async _queuePeek(queue, opts) {
    assertQueueSeg("queue", queue);
    const reply = await this.queueRequest(queue, {
      op: "peek",
      after: opts?.after !== undefined ? toBigIntSeq(opts.after) : 0n,
      before: opts?.before !== undefined ? toBigIntSeq(opts.before) : 0n,
      limit: Math.max(1, Math.min(200, Math.trunc(opts?.limit ?? 25))),
      subjectFilter: opts?.subject ?? "",
      newestFirst: opts?.newestFirst ?? true,
      includePayload: opts?.includePayload ?? true
    });
    if (reply.kind !== "peeked")
      throw new QueueError("unexpected reply", 0);
    return {
      first: reply.first,
      last: reply.last,
      total: reply.total,
      bytes: reply.bytes,
      more: reply.more,
      messages: reply.messages.map(wrapPeekedMessage)
    };
  }
  async _queueGet(queue, seq) {
    assertQueueSeg("queue", queue);
    const reply = await this.queueRequest(queue, { op: "get", seq });
    if (reply.kind !== "message")
      throw new QueueError("unexpected reply", 0);
    return reply.message ? wrapPeekedMessage(reply.message) : null;
  }
  async _queueDelete(queue, seqs) {
    assertQueueSeg("queue", queue);
    if (seqs.length === 0)
      return { deleted: 0n, freedBytes: 0n };
    const reply = await this.queueRequest(queue, { op: "delete", seqs: [...seqs] });
    if (reply.kind !== "deleted")
      throw new QueueError("unexpected reply", 0);
    return { deleted: reply.deleted, freedBytes: reply.freedBytes };
  }
  async _queuePurge(queue, opts) {
    assertQueueSeg("queue", queue);
    const reply = await this.queueRequest(queue, {
      op: "purge",
      beforeSeq: opts?.beforeSeq !== undefined ? toBigIntSeq(opts.beforeSeq) : 0n,
      subjectFilter: opts?.subject ?? "",
      limit: Math.max(0, Math.trunc(opts?.limit ?? 0))
    }, false);
    if (reply.kind !== "purged")
      throw new QueueError("unexpected reply", 0);
    return { deleted: reply.deleted, freedBytes: reply.freedBytes, more: reply.more };
  }
  async _queueRequeue(queue, seqs, all, opts) {
    assertQueueSeg("queue", queue);
    if (!all && seqs.length === 0) {
      return { requeued: 0n, deleted: 0n, skipped: 0n, more: false, errors: [] };
    }
    const reply = await this.queueRequest(queue, {
      op: "requeue",
      seqs: [...seqs],
      all,
      limit: Math.max(0, Math.trunc(opts?.limit ?? 0)),
      subjectFilter: opts?.subject ?? "",
      targetQueue: opts?.targetQueue ?? "",
      targetSubject: opts?.targetSubject ?? "",
      keep: Boolean(opts?.keep)
    }, false);
    if (reply.kind !== "requeued")
      throw new QueueError("unexpected reply", 0);
    return {
      requeued: reply.requeued,
      deleted: reply.deleted,
      skipped: reply.skipped,
      more: reply.more,
      errors: reply.errors
    };
  }
  async _setQueueControls(queue, controls) {
    assertQueueSeg("queue", queue);
    const answer = await this.adminRequest("PATCH", `/queues/${pathSegment(queue)}/controls`, serializeQueueControls(controls));
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return parseQueueInfo(data.queue ?? data);
  }
  async _queuePauseAction(queue, action) {
    assertQueueSeg("queue", queue);
    const answer = await this.adminRequest("POST", `/queues/${pathSegment(queue)}/${action}`);
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return parseQueueInfo(data.queue ?? data);
  }
  async _setConsumerControls(queue, consumer, controls) {
    assertQueueSeg("queue", queue);
    assertQueueSeg("consumer", consumer);
    const answer = await this.adminRequest("PATCH", `/queues/${pathSegment(queue)}/consumers/${pathSegment(consumer)}/controls`, serializeQueueControls(controls));
    if (!answer.ok) {
      const msg = extractAnswerError(answer);
      if (answer.status === 404 && msg.includes("has no consumer"))
        return null;
      throw new ResourceError(answer.status, msg);
    }
    return parseConsumerControlsReply(answer.json());
  }
  async _consumerPauseAction(queue, consumer, action) {
    assertQueueSeg("queue", queue);
    assertQueueSeg("consumer", consumer);
    const answer = await this.adminRequest("POST", `/queues/${pathSegment(queue)}/consumers/${pathSegment(consumer)}/${action}`);
    if (!answer.ok) {
      const msg = extractAnswerError(answer);
      if (answer.status === 404 && msg.includes("has no consumer"))
        return null;
      throw new ResourceError(answer.status, msg);
    }
    return parseConsumerControlsReply(answer.json());
  }
  async _deleteConsumer(queue, consumer) {
    assertQueueSeg("queue", queue);
    assertQueueSeg("consumer", consumer);
    const answer = await this.adminRequest("DELETE", `/queues/${pathSegment(queue)}/consumers/${pathSegment(consumer)}`);
    if (answer.status === 404)
      return false;
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return Boolean(data.deleted ?? true);
  }
  async _ensureDatabase(name, opts) {
    const payload = {};
    if (opts?.tolerance !== undefined)
      payload.tolerance = opts.tolerance;
    if (opts?.readReplicas !== undefined)
      payload.readReplicas = opts.readReplicas;
    if (opts?.backup !== undefined)
      payload.backup = opts.backup;
    const answer = await this.adminRequest("PUT", `/databases/${pathSegment(name)}`, payload);
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return {
      applied: parseApplied(data.applied),
      database: parseDatabaseInfo(data.database ?? {})
    };
  }
  async listDatabases() {
    const answer = await this.adminRequest("GET", "/databases");
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return (data.databases ?? []).map(parseDatabaseInfo);
  }
  async _deleteDatabase(name) {
    const answer = await this.adminRequest("DELETE", `/databases/${pathSegment(name)}`);
    if (answer.ok)
      return true;
    if (answer.status === 404)
      return false;
    throw new ResourceError(answer.status, extractAnswerError(answer));
  }
  async _ensureCatalog(name, opts) {
    const payload = {};
    if (opts?.tolerance !== undefined)
      payload.tolerance = opts.tolerance;
    if (opts?.readReplicas !== undefined)
      payload.readReplicas = opts.readReplicas;
    const answer = await this.adminRequest("PUT", `/catalogs/${pathSegment(name)}`, payload);
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return {
      applied: parseApplied(data.applied),
      catalog: parseCatalogInfo(data.catalog ?? {})
    };
  }
  async listCatalogs() {
    const answer = await this.adminRequest("GET", "/catalogs");
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return (data.catalogs ?? []).map(parseCatalogInfo);
  }
  async _deleteCatalog(name) {
    const answer = await this.adminRequest("DELETE", `/catalogs/${pathSegment(name)}`);
    if (answer.ok)
      return true;
    if (answer.status === 404)
      return false;
    throw new ResourceError(answer.status, extractAnswerError(answer));
  }
  async _sql(database, query, values, opts) {
    const [sql, params] = resolveSql(query, values);
    const deadline = nowMs() + 8000;
    let wait = 50;
    for (;; ) {
      try {
        return await this.sqlOnce(database, sql, params, opts);
      } catch (e) {
        if (e instanceof InFlightDisconnectError)
          throw new UnknownError("disconnected");
        const refused = e instanceof SqlError && e.code === "57P03" && e.status === 503;
        if (!refused || opts?.session !== undefined || this.closed || nowMs() + wait > deadline)
          throw e;
      }
      await new Promise((r) => setTimeout(r, wait));
      wait = Math.min(wait * 2, 500);
    }
  }
  async sqlOnce(database, sql, params, opts) {
    if (this.closed)
      throw new ClosedError("the client is closed");
    const stale = Boolean(opts?.stale) && opts?.session === undefined;
    const minLsn = opts?.minLsn;
    const target = this.routeTarget(ROUTE_DB, database, stale);
    const peer = await this.peerFor(target);
    if (peer) {
      try {
        return await peer.sql(database, sql, params, opts?.session, stale, minLsn);
      } catch (e) {
        if (e instanceof InFlightDisconnectError)
          throw new UnknownError("disconnected");
        if (!(e instanceof ClosedError) || opts?.session !== undefined || this.closed)
          throw e;
      }
    }
    if (!this.socket)
      throw new ClosedError("disconnected");
    let frame;
    const id = this.nextSearch++;
    frame = encodeSql(id, database, sql, params, opts?.session, stale, minLsn);
    if (frame.length - 4 > this.maxPayload)
      throw new RangeError(`request larger than ${this.maxPayload} bytes`);
    return new Promise((resolve, reject) => {
      this.sqls.set(id, { resolve, reject });
      this.socket.write(frame);
    });
  }
  _sqlStream(database, query, values, opts) {
    const [sql, params] = resolveSql(query, values);
    const client = this;
    const stale = Boolean(opts?.stale) && opts?.session === undefined;
    const minLsn = opts?.minLsn;
    let active = null;
    let cancelled = false;
    let session;
    let lsn;
    const cancel = () => {
      if (cancelled)
        return;
      cancelled = true;
      if (active) {
        active.cancel();
        active = null;
      }
    };
    async function* iterate() {
      const deadline = nowMs() + 8000;
      let wait = 50;
      let yieldedAny = false;
      try {
        for (;; ) {
          if (cancelled)
            return;
          if (client.closed)
            throw new ClosedError("the client is closed");
          try {
            const target = client.routeTarget(ROUTE_DB, database, stale);
            const peer = await client.peerFor(target);
            if (cancelled)
              return;
            let inner;
            if (peer) {
              inner = peer.sqlStream(database, sql, params, opts?.session, stale, minLsn);
            } else {
              if (!client.socket)
                throw new ClosedError("disconnected");
              const id = client.nextSearch++;
              const frame = encodeSql(id, database, sql, params, opts?.session, stale, minLsn);
              if (frame.length - 4 > client.maxPayload) {
                throw new RangeError(`request larger than ${client.maxPayload} bytes`);
              }
              const sock = client.socket;
              inner = new SocketSqlStream(() => {
                client.sqlStreams.delete(id);
                if (client.socket === sock && !client.closed)
                  sock.write(encodeSqlCancel(id));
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
            if (cancelled)
              return;
            if (e instanceof InFlightDisconnectError)
              throw new UnknownError("disconnected");
            const refused = e instanceof SqlError && e.code === "57P03" && e.status === 503;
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
      }
    };
  }
  async kvRequest(name, op, stale) {
    const repeatable = op.op === "get" || op.op === "scan";
    const deadline = nowMs() + 8000;
    let wait = 50;
    for (;; ) {
      if (this.closed)
        throw new ClosedError("the client is closed");
      let reply;
      try {
        const target = this.routeTarget(ROUTE_KV, name, stale);
        const peer = await this.peerFor(target);
        if (peer) {
          reply = await peer.kv(name, op);
        } else {
          if (!this.socket)
            throw new ClosedError("disconnected");
          const id = this.nextSearch++;
          const frame = encodeKv(id, name, op);
          reply = await new Promise((resolve, reject) => {
            this.kvs.set(id, { resolve, reject });
            this.socket.write(frame);
          });
        }
      } catch (e) {
        if (e instanceof InFlightDisconnectError && !repeatable)
          throw new UnknownError("disconnected");
        if (!(e instanceof ClosedError) || this.closed || nowMs() + wait > deadline) {
          throw e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
        }
        await new Promise((r) => setTimeout(r, wait));
        wait = Math.min(wait * 2, 500);
        continue;
      }
      if (reply.kind !== "error")
        return reply;
      if ((reply.code === KV_UNAVAILABLE || reply.code === KV_MOVED) && nowMs() + wait <= deadline) {
        await new Promise((r) => setTimeout(r, wait));
        wait = Math.min(wait * 2, 500);
        continue;
      }
      throw new KvError(reply.message, reply.code);
    }
  }
  async queueRequest(queue, op, repeatable = true) {
    const deadline = nowMs() + 8000;
    let wait = 50;
    for (;; ) {
      if (this.closed)
        throw new ClosedError("the client is closed");
      let reply;
      try {
        const target = queue ? this.routeTarget(ROUTE_QUEUE, queue, false) : null;
        const peer = await this.peerFor(target);
        if (peer) {
          reply = await peer.queue(queue, op);
        } else {
          if (!this.socket)
            throw new ClosedError("disconnected");
          const id = this.nextSearch++;
          const frame = encodeQueue(id, queue, op);
          reply = await new Promise((resolve, reject) => {
            this.queues.set(id, { resolve, reject });
            this.socket.write(frame);
          });
        }
      } catch (e) {
        if (e instanceof InFlightDisconnectError && !repeatable)
          throw new UnknownError("disconnected");
        if (!(e instanceof ClosedError) || !repeatable || this.closed || nowMs() + wait > deadline) {
          throw e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
        }
        await new Promise((r) => setTimeout(r, wait));
        wait = Math.min(wait * 2, 500);
        continue;
      }
      if (reply.kind !== "error")
        return reply;
      if ((reply.code === KV_UNAVAILABLE || reply.code === KV_MOVED) && nowMs() + wait <= deadline) {
        await new Promise((r) => setTimeout(r, wait));
        wait = Math.min(wait * 2, 500);
        continue;
      }
      throw new QueueError(reply.message, reply.code);
    }
  }
  async lock(name, opts = {}) {
    const reply = await this.lockRequest(lockAcquireOp(name, opts), false);
    if (reply.kind === "busy")
      return null;
    if (reply.kind !== "granted")
      throw new LockError("unexpected reply", 0);
    return this.held(name, reply.token, reply.leaseMs, opts.onLost);
  }
  async listLocks(prefix = "") {
    const reply = await this.lockRequest({ op: "list", prefix }, true);
    if (reply.kind !== "list")
      throw new LockError("unexpected reply", 0);
    return reply.locks;
  }
  async lockSession(opts = {}) {
    const leaseMs = Math.max(1, Math.round(opts.leaseMs ?? 15000));
    const owner = opts.owner ?? "";
    const reply = await this.lockRequest({ op: "openSession", leaseMs, owner }, false);
    if (reply.kind !== "session")
      throw new LockError("unexpected reply", 0);
    const id = reply.id;
    const effectiveLease = reply.leaseMs;
    let lost = false;
    let closed = false;
    let renewing = false;
    let expiresAt = nowMs() + effectiveLease;
    const listeners = new Set;
    const markLost = () => {
      if (lost)
        return;
      lost = true;
      clearInterval(timer);
      if (!closed)
        opts.onLost?.();
      for (const fn of listeners)
        fn();
      listeners.clear();
    };
    const isLost = () => {
      if (!lost && nowMs() >= expiresAt)
        markLost();
      return lost;
    };
    const timer = setInterval(async () => {
      if (closed || lost || renewing)
        return;
      if (nowMs() >= expiresAt) {
        markLost();
        return;
      }
      renewing = true;
      const attemptAt = nowMs();
      try {
        await this.lockRequest({ op: "renewSession", id }, true);
        if (!lost && !closed)
          expiresAt = attemptAt + effectiveLease;
      } catch (e) {
        if (e instanceof LockError && e.code === LOCK_NOT_FOUND || nowMs() >= expiresAt)
          markLost();
      } finally {
        renewing = false;
      }
    }, Math.max(1, Math.floor(effectiveLease / 3)));
    timer.unref?.();
    return {
      id,
      get lost() {
        return isLost();
      },
      lock: async (name, lockOpts = {}) => {
        if (isLost() || closed)
          throw new LockError("the lock session is not active", LOCK_NOT_FOUND);
        const full = lockOpts.mode === "read" ? { mode: "read", leaseMs: effectiveLease, waitMs: lockOpts.waitMs, owner: lockOpts.owner ?? owner } : {
          mode: "write",
          maxWriters: lockOpts.maxWriters,
          leaseMs: effectiveLease,
          waitMs: lockOpts.waitMs,
          owner: lockOpts.owner ?? owner
        };
        const r = await this.lockRequest(lockAcquireOp(name, full, id), false);
        if (r.kind === "busy")
          return null;
        if (r.kind !== "granted")
          throw new LockError("unexpected reply", 0);
        let released = false;
        const cb = () => {
          if (!released)
            lockOpts.onLost?.();
        };
        if (lockOpts.onLost)
          listeners.add(cb);
        return {
          name,
          token: r.token,
          get lost() {
            return isLost();
          },
          release: async () => {
            if (released)
              return;
            released = true;
            if (lockOpts.onLost)
              listeners.delete(cb);
            if (isLost())
              return;
            try {
              await this.lockRequest({ op: "release", name, token: r.token }, true);
            } catch (e) {
              if (!(e instanceof LockError && e.code === LOCK_NOT_FOUND))
                throw e;
            }
          }
        };
      },
      close: async () => {
        if (closed)
          return;
        closed = true;
        markLost();
        try {
          await this.lockRequest({ op: "closeSession", id }, true);
        } catch (e) {
          if (!(e instanceof LockError && e.code === LOCK_NOT_FOUND))
            throw e;
        }
      }
    };
  }
  held(name, token, leaseMs, onLost) {
    let lost = false;
    let released = false;
    let renewing = false;
    let expiresAt = nowMs() + leaseMs;
    const markLost = () => {
      if (lost || released)
        return;
      lost = true;
      clearInterval(timer);
      onLost?.();
    };
    const timer = setInterval(async () => {
      if (released || lost || renewing)
        return;
      if (nowMs() >= expiresAt) {
        markLost();
        return;
      }
      renewing = true;
      const attemptAt = nowMs();
      try {
        await this.lockRequest({ op: "renew", name, token }, true);
        if (!lost && !released)
          expiresAt = attemptAt + leaseMs;
      } catch (e) {
        if (e instanceof LockError && e.code === LOCK_NOT_FOUND || nowMs() >= expiresAt)
          markLost();
      } finally {
        renewing = false;
      }
    }, Math.max(1, Math.floor(leaseMs / 3)));
    timer.unref?.();
    return {
      name,
      token,
      get lost() {
        if (!lost && !released && nowMs() >= expiresAt)
          markLost();
        return lost;
      },
      release: async () => {
        if (released)
          return;
        released = true;
        clearInterval(timer);
        try {
          await this.lockRequest({ op: "release", name, token }, true);
        } catch (e) {
          if (!(e instanceof LockError && e.code === LOCK_NOT_FOUND))
            throw e;
        }
      }
    };
  }
  async lockRequest(op, repeatable) {
    const canRepeat = repeatable || op.op !== "acquire" && op.op !== "openSession";
    const deadline = nowMs() + 20000;
    let backoff = 50;
    for (;; ) {
      let retry;
      try {
        const reply = await this.lockOnce(op);
        if (reply.kind !== "error")
          return reply;
        if (reply.code !== LOCK_UNAVAILABLE && reply.code !== LOCK_MOVED) {
          throw new LockError(reply.message, reply.code);
        }
        retry = new LockError(reply.message, reply.code);
      } catch (e) {
        if (e instanceof InFlightDisconnectError && !canRepeat)
          throw new UnknownError("disconnected");
        if (!(e instanceof ClosedError) || this.closed)
          throw e;
        retry = e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
      }
      if (nowMs() + backoff > deadline)
        throw retry;
      await new Promise((resolve) => setTimeout(resolve, backoff));
      backoff = Math.min(backoff * 2, 500);
    }
  }
  async lockOnce(op) {
    if (this.closed)
      throw new ClosedError("the client is closed");
    const target = this.routeTarget(ROUTE_LOCKS, "", false);
    const peer = await this.peerFor(target);
    if (peer)
      return peer.lock(op);
    if (!this.socket)
      throw new ClosedError("disconnected");
    const id = this.nextSearch++;
    return new Promise((resolve, reject) => {
      this.locks.set(id, { resolve, reject });
      this.socket.write(encodeLock(id, op));
    });
  }
  async publishDelayed(subject, payload = EMPTY_BYTES, opts = {}) {
    if (this.closed)
      throw new ClosedError("the client is closed");
    const bytes = typeof payload === "string" ? utf82.encode(payload) : payload;
    if (bytes.length > this.maxPayload)
      throw new RangeError(`payload larger than ${this.maxPayload} bytes`);
    const h = opts.headers;
    const headers = !h ? EMPTY_HEADERS : Array.isArray(h) ? h : Object.entries(h);
    const at = opts.at === undefined ? null : toTimestampDate(opts.at);
    const reply = await this.timerRequest({
      op: "delay",
      subject,
      reply: opts.reply ?? "",
      msgId: opts.msgId ?? "",
      headers,
      payload: bytes,
      delayMs: Math.max(0, opts.delayMs ?? 0),
      at,
      sync: Boolean(opts.sync)
    });
    if (reply.kind !== "delayed")
      throw new TimerError("unexpected reply", 0);
    return { at: reply.at, replaced: reply.replaced };
  }
  async cancelDelayed(msgId) {
    const reply = await this.timerRequest({ op: "cancel", msgId });
    if (reply.kind !== "cancelled")
      throw new TimerError("unexpected reply", 0);
    return reply.found;
  }
  async timerRequest(op) {
    const repeatable = op.op === "cancel" || op.op === "delay" && op.msgId.length > 0;
    const deadline = nowMs() + 1e4;
    let backoff = 50;
    for (;; ) {
      if (this.closed)
        throw new ClosedError("the client is closed");
      let retry;
      try {
        if (!this.socket)
          throw new ClosedError("disconnected");
        const socket = this.socket;
        const id = this.nextSearch++;
        const reply = await new Promise((resolve, reject) => {
          this.timers.set(id, { resolve, reject });
          socket.write(encodeTimer(id, op));
        });
        if (reply.kind !== "error")
          return reply;
        if (reply.code !== KV_UNAVAILABLE)
          throw new TimerError(reply.message, reply.code);
        retry = new TimerError(reply.message, reply.code);
      } catch (e) {
        if (e instanceof InFlightDisconnectError && !repeatable)
          throw new UnknownError("disconnected");
        if (!(e instanceof ClosedError) || this.closed)
          throw e;
        retry = e instanceof InFlightDisconnectError ? new ClosedError(e.message) : e;
      }
      if (nowMs() + backoff > deadline)
        throw retry;
      await new Promise((resolve) => setTimeout(resolve, backoff));
      backoff = Math.min(backoff * 2, 500);
    }
  }
  schedule(name) {
    return new ScheduleHandle(this, name);
  }
  async listSchedules() {
    const answer = await this.adminRequest("GET", "/schedules");
    if (!answer.ok)
      throw new ResourceError(answer.status, extractAnswerError(answer));
    const data = answer.json();
    return (data.schedules ?? []).map(parseScheduleInfo);
  }
  ensureSchedule(name, spec) {
    return this.schedule(name).ensure(spec);
  }
  deleteSchedule(name) {
    return this.schedule(name).delete();
  }
  pauseSchedule(name) {
    return this.schedule(name).pause();
  }
  resumeSchedule(name) {
    return this.schedule(name).resume();
  }
  runSchedule(name) {
    return this.schedule(name).run();
  }
  subscribe(pattern, handler) {
    if (this.closed)
      throw new ClosedError("the client is closed");
    const sid = this.nextSid++;
    this.subs.set(sid, { pattern, handler });
    if (this.socket)
      this.socket.write(encodeSub(sid, pattern));
    return {
      unsubscribe: () => {
        if (this.subs.delete(sid) && this.socket)
          this.socket.write(encodeUnsub(sid));
      }
    };
  }
  flush() {
    if (this.closed)
      return Promise.reject(new ClosedError("the client is closed"));
    return new Promise((resolve, reject) => {
      this.flushes.push({ resolve, reject });
      if (this.socket)
        this.socket.write(PING);
      else
        this.pending.push(PING);
    });
  }
  async close() {
    if (this.closed)
      return;
    this.closed = true;
    this.failFlushes(new ClosedError("the client is closed"));
    for (const waiting of [...this.replies.values()])
      waiting.reject(new ClosedError("the client is closed"));
    this.failSearches(new ClosedError("the client is closed"));
    for (const peer of this.peers.values())
      peer.close();
    this.peers.clear();
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      await new Promise((resolve) => socket.end(resolve));
      socket.destroy();
    }
    this.opts.onStatus?.("closed");
  }
  send(frame) {
    if (this.socket) {
      this.socket.write(frame);
    } else {
      if (this.pending.length >= (this.opts.maxPending ?? 1e4)) {
        throw new ClosedError("disconnected, and too many messages are waiting");
      }
      this.pending.push(frame);
    }
  }
  auth() {
    const { token, user, password } = this.opts;
    if (token)
      return { token };
    if (user && password != null)
      return { user, password };
    throw new Error("give a token, or a user and password");
  }
  establish() {
    return this.handshakeFirst(connectOrder(this.opts.seeds, this.known, false, this.lastGood), (a) => {
      this.lastGood = a;
    });
  }
  async handshakeFirst(candidates, connected) {
    let last = "no nodes";
    let rateLimited = null;
    let incompatible = null;
    for (const addr of candidates) {
      try {
        const session = await this.handshake(addr);
        connected(addr);
        return session;
      } catch (e) {
        if (e instanceof RefusedError)
          throw e;
        if (e instanceof RateLimitedError)
          rateLimited = `${addr}: ${e.message}`;
        else if (e instanceof IncompatibleVersionError)
          incompatible = `${addr}: ${e.message}`;
        else
          last = `${addr}: ${e.message}`;
      }
    }
    if (rateLimited)
      throw new RateLimitedError(rateLimited);
    if (incompatible)
      throw new IncompatibleVersionError(incompatible);
    throw new UnreachableError(`no node could be reached: ${last}`);
  }
  async handshake(addr) {
    const { host, port } = parseAddr(addr);
    const auth = this.auth();
    const timeout = this.opts.connectTimeoutMs ?? 3000;
    const deadline = nowMs() + timeout;
    const ca = await rootFor(host, port, this.opts.pin, timeout);
    const remaining = deadline - nowMs();
    if (remaining <= 0)
      throw new Error("timed out");
    return new Promise((resolve, reject) => {
      const socket = tlsConnect({ host, port, ca, servername: SERVER_NAME, minVersion: "TLSv1.3", ecdhCurve: KEY_EXCHANGE });
      socket.setNoDelay(true);
      const splitter = new FrameSplitter;
      const fail = (e) => {
        clearTimeout(timer);
        socket.destroy();
        reject(e);
      };
      const timer = setTimeout(() => fail(new Error("timed out")), remaining);
      socket.once("secureConnect", () => socket.write(encodeConnect(this.opts.namespace, auth, this.opts.name ?? "")));
      socket.once("error", fail);
      socket.once("close", () => fail(new Error("closed during the handshake")));
      socket.once("data", (chunk) => {
        try {
          const frames = splitter.push(chunk);
          const first = frames[0] ? decode(frames[0]) : null;
          if (first?.type === "connected") {
            if (first.version < MIN_VERSION || first.version > VERSION) {
              fail(new IncompatibleVersionError(`server negotiated unsupported protocol version ${first.version} (client supports ${MIN_VERSION}..=${VERSION})`));
              return;
            }
            if ((first.features & ~FEATURES) !== 0n) {
              fail(new IncompatibleVersionError(`server negotiated unsupported feature bits 0x${first.features.toString(16)} (client supports 0x${FEATURES.toString(16)})`));
              return;
            }
            clearTimeout(timer);
            socket.removeAllListeners();
            resolve({ socket, connected: first, splitter, extra: frames.slice(1) });
          } else if (first?.type === "err" && first.code === ERR_AUTH) {
            fail(new RefusedError(first.message));
          } else if (first?.type === "err" && first.code === ERR_RATE_LIMITED) {
            fail(new RateLimitedError(first.message));
          } else if (first?.type === "err" && first.code === ERR_VERSION) {
            fail(new IncompatibleVersionError(first.message));
          } else {
            fail(new Error(first?.type === "err" ? first.message : "unexpected answer to CONNECT"));
          }
        } catch (e) {
          fail(e);
        }
      });
    });
  }
  attach({ socket, connected, splitter, extra }) {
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
    socket.on("data", (chunk) => {
      try {
        for (const frame of splitter.push(chunk))
          this.handle(decode(frame));
      } catch {
        socket.destroy();
      }
    });
    socket.on("error", () => {});
    socket.on("close", () => this.lost(socket));
    for (const [sid, sub] of this.subs)
      socket.write(encodeSub(sid, sub.pattern));
    for (const frame of this.pending.splice(0))
      socket.write(frame);
  }
  handle(frame) {
    switch (frame.type) {
      case "msg": {
        const { subject, reply, headers, payload } = frame;
        this.subs.get(frame.sid)?.handler({
          subject,
          reply,
          headers,
          payload,
          text: () => text2.decode(payload),
          header: (name) => {
            const lower = name.toLowerCase();
            return headers.find(([n]) => n.toLowerCase() === lower)?.[1];
          },
          respond: (answer = EMPTY_BYTES, opts) => {
            if (!reply)
              return false;
            this.publish(reply, answer, opts);
            return true;
          }
        });
        break;
      }
      case "pong":
        this.flushes.shift()?.resolve();
        break;
      case "search": {
        const waiting = this.searches.get(frame.id);
        this.searches.delete(frame.id);
        waiting?.resolve(frame.body);
        break;
      }
      case "search_chunk":
        dispatchSearchChunk(frame.id, frame.flags, frame.body, this.searches);
        break;
      case "sql":
        dispatchSqlResp(frame.id, frame.status, frame.body, this.sqls, this.sqlStreams);
        break;
      case "admin": {
        const waiting = this.admins.get(frame.id);
        this.admins.delete(frame.id);
        const body = frame.body;
        waiting?.resolve({
          status: frame.status,
          body,
          ok: frame.status >= 200 && frame.status < 300,
          text: () => text2.decode(body),
          json: () => JSON.parse(text2.decode(body))
        });
        break;
      }
      case "sql_chunk":
        dispatchSqlChunk(frame.id, frame.kind, frame.body, this.sqls, this.sqlStreams);
        break;
      case "lock": {
        const waiting = this.locks.get(frame.id);
        this.locks.delete(frame.id);
        waiting?.resolve(frame.reply);
        break;
      }
      case "timer": {
        const waiting = this.timers.get(frame.id);
        this.timers.delete(frame.id);
        waiting?.resolve(frame.reply);
        break;
      }
      case "kv": {
        const waiting = this.kvs.get(frame.id);
        this.kvs.delete(frame.id);
        waiting?.resolve(frame.reply);
        break;
      }
      case "queue": {
        const waiting = this.queues.get(frame.id);
        this.queues.delete(frame.id);
        waiting?.resolve(frame.reply);
        break;
      }
      case "ping":
        this.socket?.write(PONG);
        break;
      case "nodes":
        this.known = frame.nodes;
        break;
      case "routes":
        this.applyRoutes(frame.epoch, frame.routes);
        break;
      case "err":
        this.lastError = frame.message;
        if (frame.code === ERR_PERMISSION || frame.code === ERR_SUBJECT)
          this.opts.onError?.(frame.message);
        else
          this.socket?.destroy();
        break;
    }
  }
  failSearches(e) {
    for (const waiting of this.searches.values())
      waiting.reject(e);
    this.searches.clear();
    for (const waiting of this.admins.values())
      waiting.reject(e);
    this.admins.clear();
    for (const waiting of this.locks.values())
      waiting.reject(e);
    this.locks.clear();
    for (const waiting of this.timers.values())
      waiting.reject(e);
    this.timers.clear();
    for (const waiting of this.kvs.values())
      waiting.reject(e);
    this.kvs.clear();
    for (const waiting of this.queues.values())
      waiting.reject(e);
    this.queues.clear();
    for (const waiting of this.sqls.values())
      waiting.reject(e);
    this.sqls.clear();
    for (const stream of this.sqlStreams.values())
      stream.fail(e);
    this.sqlStreams.clear();
  }
  failFlushes(e) {
    for (const flush of this.flushes.splice(0))
      flush.reject(e);
    this.pending = this.pending.filter((frame) => frame !== PING);
  }
  lost(socket) {
    if (this.socket !== socket || this.closed)
      return;
    this.socket = null;
    this.failFlushes(new ClosedError("disconnected"));
    this.failSearches(new InFlightDisconnectError("disconnected"));
    this.opts.onStatus?.("reconnecting", this.lastError ?? undefined);
    this.reconnect();
  }
  async reconnect() {
    let backoff = 100;
    while (!this.closed) {
      try {
        const session = await this.establish();
        if (this.closed)
          return session.socket.destroy();
        this.attach(session);
        this.opts.onStatus?.("connected");
        return;
      } catch (e) {
        if (e instanceof RefusedError || e instanceof IncompatibleVersionError) {
          this.closed = true;
          this.lastError = e.message;
          this.opts.onStatus?.("closed", e.message);
          return;
        }
        if (e instanceof RateLimitedError) {
          backoff = Math.max(backoff, 500);
          backoff += backoff * Math.random() * 0.5;
        }
        await new Promise((resolve) => setTimeout(resolve, backoff));
        backoff = Math.min(backoff * 2, 2000);
      }
    }
  }
}
async function runInSnapshot(catalog, take, close, fn) {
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
          search: (query = {}) => live.search({ ...query, snapshot: id })
        };
      }
    });
  } finally {
    await close(id).catch(() => {});
  }
}

class CatalogHandle {
  client;
  name;
  constructor(client, name) {
    this.client = client;
    this.name = name;
  }
  listCollections() {
    return this.client._listCollections(this.name);
  }
  getCollection(name) {
    return this.client._getCollection(this.name, name);
  }
  ensureCollection(name, spec) {
    return this.client._ensureCollection(this.name, name, spec);
  }
  diffSchema(name, spec) {
    return this.client._diffSchema(this.name, name, spec);
  }
  deleteCollection(name) {
    return this.client._deleteCollection(this.name, name);
  }
  snapshot(fn) {
    return runInSnapshot(this, () => this.client._createSnapshot(this.name), (id) => this.client._closeSnapshot(this.name, id), fn);
  }
  collection(name) {
    return new CollectionHandle(this.client, this.name, name);
  }
}

class CollectionHandle {
  client;
  catalog;
  name;
  constructor(client, catalog, name) {
    this.client = client;
    this.catalog = catalog;
    this.name = name;
  }
  ensure(spec) {
    return this.client._ensureCollection(this.catalog, this.name, spec);
  }
  diffSchema(spec) {
    return this.client._diffSchema(this.catalog, this.name, spec);
  }
  info() {
    return this.client._getCollection(this.catalog, this.name);
  }
  async waitReady(opts) {
    const timeoutMs = opts?.timeoutMs ?? 30000;
    const pollMs = Math.max(1, opts?.pollIntervalMs ?? 100);
    const deadline = nowMs() + timeoutMs;
    for (;; ) {
      const info = await this.info();
      if (!info) {
        throw new SearchError(SEARCH_NOT_FOUND, `collection '${this.catalog}.${this.name}' does not exist`);
      }
      if (!info.reindexing)
        return info;
      const rem = deadline - nowMs();
      if (rem <= 0) {
        throw new TimeoutError("timed out waiting for collection to be ready");
      }
      await new Promise((r) => setTimeout(r, Math.min(pollMs, rem)));
    }
  }
  search(query = {}) {
    return this.client._searchCollection(this.catalog, this.name, query);
  }
  get(id) {
    return this.client._getDoc(this.catalog, this.name, id);
  }
  upsert(doc) {
    return this.client._upsertDoc(this.catalog, this.name, doc);
  }
  patch(id, patch) {
    return this.client._patchDoc(this.catalog, this.name, id, patch);
  }
  delete(id) {
    return this.client._deleteDoc(this.catalog, this.name, id);
  }
  deleteWhere(opts) {
    return this.client._deleteWhere(this.catalog, this.name, opts);
  }
  import(docs) {
    return this.client._importDocs(this.catalog, this.name, docs);
  }
}
var connect = Client.connect;
export {
  Bound,
  CONTENT_TYPE,
  CatalogHandle,
  Client,
  ClosedError,
  CollectionHandle,
  Consumer,
  DLQ_CONSUMER_HEADER,
  DLQ_DELIVERIES_HEADER,
  DLQ_MSG_ID_HEADER,
  DLQ_QUEUE_HEADER,
  DLQ_SEQ_HEADER,
  DLQ_SUBJECT_HEADER,
  DatabaseHandle,
  ERR_VERSION,
  FEATURES,
  IncompatibleVersionError,
  KEY_BASE64_HEADER,
  KEY_HEADER,
  KV_HEADER,
  Kv,
  KvError,
  KvStore,
  LdpError,
  LockError,
  MAX_DELAY_MS,
  MIN_VERSION,
  NamespaceAdmin,
  NoRespondersError,
  OP_HEADER,
  QueueError,
  QueueHandle,
  RateLimitedError,
  RefusedError,
  ResourceError,
  SCHEDULE_HEADER,
  SEARCH_CHUNK_FINAL,
  SEARCH_CONFLICT,
  SEARCH_INTERNAL,
  SEARCH_INVALID,
  SEARCH_MEMORY_FULL,
  SEARCH_NOT_FOUND,
  SEARCH_PAYLOAD_TOO_LARGE,
  SEARCH_PERMISSION,
  SEARCH_UNAUTHENTICATED,
  SEARCH_UNAVAILABLE,
  STATUS_HEADER,
  STATUS_NO_RESPONDERS,
  ScheduleHandle,
  SearchError,
  SqlAnswerBuilder,
  SqlChunkDecoder,
  SqlError,
  TICK_HEADER,
  TIME_HEADER,
  T_SEARCH_CHUNK,
  TimeoutError,
  TimerError,
  UnknownError,
  UnreachableError,
  VERSION,
  VERSION_HEADER,
  bind,
  connect,
  connectOrder,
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
  encodeSearch2 as encodeSearchOp,
  encodeSqlCancel,
  encodeTimer,
  encodeUpsertDoc,
  fingerprint,
  kvErrorKind,
  newInbox,
  parseAddr,
  parseDeadLetterHeaders,
  parseKvEvent,
  parseOptTimestamp,
  parseScheduleInfo,
  parseTimestamp,
  provisionContainerNames,
  runProvision,
  searchCodeToStatus,
  splitPin,
  statusErrorKind,
  statusToSearchCode,
  subject,
  subjectToken,
  toRfc3339,
  toTimestampDate,
  toUnixMicros,
  wholeSecs
};
