// The client's errors, the same shape as the Bun client's and the same kinds
// as the Rust client's `Error`: every error is an `LdpError` with a `kind`.

import { KV_CONFLICT, KV_FULL, KV_INVALID, KV_MOVED, KV_NOT_FOUND, KV_PERMISSION, KV_UNAVAILABLE, KV_UNKNOWN } from './proto.ts';

/**
 * What went wrong, the same for every primitive (and the same kinds as the
 * Rust client's `Error`): check `err.kind`, or the matching getter
 * (`err.conflict`, `err.unknown`, …) on any `LdpError`.
 */
export type ErrorKind =
  /** The request is malformed or refused as invalid; nothing was done. */
  | 'invalid'
  /** An expected version, lock mode or transaction snapshot no longer holds; nothing was written. For SQL (`40001`): run the transaction again. */
  | 'conflict'
  | 'notFound'
  /** Credentials refused, or no access to the namespace or operation. */
  | 'permission'
  /** The request could not be taken now (no leader, primary changing); nothing was done. Retry later. */
  | 'unavailable'
  /** The write may or may not have happened. Never blindly retry without an idempotency check. */
  | 'unknown'
  /** A size or memory limit refuses the write; nothing was written. */
  | 'full'
  /** The request or document is larger than allowed. */
  | 'tooLarge'
  | 'timeout'
  | 'noResponders'
  | 'closed'
  | 'unreachable'
  | 'rateLimited'
  | 'incompatibleVersion'
  | 'environment'
  | 'migration'
  | 'internal';

/** Base class for all errors raised by the ldp client. */
export class LdpError extends Error {
  constructor(
    message: string,
    readonly kind: ErrorKind = 'internal',
  ) {
    super(message);
    this.name = new.target.name;
  }
  get invalid(): boolean {
    return this.kind === 'invalid';
  }
  get conflict(): boolean {
    return this.kind === 'conflict';
  }
  get notFound(): boolean {
    return this.kind === 'notFound';
  }
  get permission(): boolean {
    return this.kind === 'permission';
  }
  get unavailable(): boolean {
    return this.kind === 'unavailable';
  }
  get unknown(): boolean {
    return this.kind === 'unknown';
  }
  get full(): boolean {
    return this.kind === 'full';
  }
  get timeout(): boolean {
    return this.kind === 'timeout';
  }
}

/** The requested transport is not available in this runtime (for example TCP in a browser). */
export class EnvironmentError extends LdpError {
  constructor(message: string) {
    super(message, 'environment');
  }
}

/** Credentials refused, revoked, or no permission for the namespace/operation. */
export class RefusedError extends LdpError {
  constructor(message: string) {
    super(message, 'permission');
  }
}

/** Too many failed logins from this user or address: back off and retry later. */
export class RateLimitedError extends LdpError {
  constructor(message: string) {
    super(message, 'rateLimited');
  }
}

/** Client and server share no supported binary protocol version. */
export class IncompatibleVersionError extends LdpError {
  constructor(message: string) {
    super(message, 'incompatibleVersion');
  }
}

/** No node could be reached. */
export class UnreachableError extends LdpError {
  constructor(message: string) {
    super(message, 'unreachable');
  }
}

/** The client is closed, or the connection dropped before the operation completed. */
export class ClosedError extends LdpError {
  constructor(message: string) {
    super(message, 'closed');
  }
}

/** No reply to a request came in time. */
export class TimeoutError extends LdpError {
  constructor(message: string) {
    super(message, 'timeout');
  }
}

/** Nobody subscribes to the request subject and no queue collects it. */
export class NoRespondersError extends LdpError {
  constructor(message: string) {
    super(message, 'noResponders');
  }
}

/**
 * The operation's outcome is unknown (for example a write or lock acquire whose
 * connection dropped after transmission, or a server `KV_UNKNOWN` reply).
 * Never blindly retry without an idempotency check or `msgId`.
 */
export class UnknownError extends LdpError {
  constructor(message: string) {
    super(message, 'unknown');
  }
}

/** The kind of a key-value, queue, lock or timer reply code (`KV_*`). */
export function kvErrorKind(code: number): ErrorKind {
  switch (code) {
    case KV_NOT_FOUND:
      return 'notFound';
    case KV_PERMISSION:
      return 'permission';
    case KV_CONFLICT:
      return 'conflict';
    case KV_UNAVAILABLE:
    case KV_MOVED:
      return 'unavailable';
    case KV_UNKNOWN:
      return 'unknown';
    case KV_INVALID:
      return 'invalid';
    case KV_FULL:
      return 'full';
    default:
      return 'internal';
  }
}

/** The kind of an HTTP status from a data-port or admin answer. */
export function statusErrorKind(status: number): ErrorKind {
  switch (status) {
    case 400:
    case 422:
      return 'invalid';
    case 401:
    case 403:
      return 'permission';
    case 404:
      return 'notFound';
    case 409:
      return 'conflict';
    case 413:
      return 'tooLarge';
    case 429:
      return 'rateLimited';
    case 503:
      return 'unavailable';
    case 507:
      return 'full';
    default:
      return status >= 400 && status < 500 ? 'invalid' : 'internal';
  }
}

/** Key-value operation error, carrying the protocol error code (`KV_*`). */
export class KvError extends LdpError {
  constructor(
    message: string,
    readonly code: number,
  ) {
    super(message, kvErrorKind(code));
  }
}

/** Queue operation error, carrying the protocol error code (`KV_*`). */
export class QueueError extends LdpError {
  constructor(
    message: string,
    readonly code: number,
  ) {
    super(message, kvErrorKind(code));
  }
}

/** Lock operation error, carrying the protocol error code (`LOCK_*`). */
export class LockError extends LdpError {
  constructor(
    message: string,
    readonly code: number,
  ) {
    super(message, kvErrorKind(code));
  }
}

/** Delayed publish error, carrying the protocol error code (`KV_*`). `full`: the namespace keeps no more delayed messages. */
export class TimerError extends LdpError {
  constructor(
    message: string,
    readonly code: number,
  ) {
    super(message, kvErrorKind(code));
  }
}

/**
 * The database refused a SQL request: its SQLSTATE `code` and HTTP `status`.
 * `conflict` (`40001`, HTTP 409): run the whole transaction again (`retry` says
 * the same); `unknown` (`40003`): the commit may or may not have happened.
 */
export class SqlError extends LdpError {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
    /** Set when the transaction is still open (aborted: `rollback` it). */
    readonly session?: string,
  ) {
    super(`${message} (${code})`, code === '40003' ? 'unknown' : statusErrorKind(status));
  }
  /** Serialization failure (`40001`, HTTP 409): retry the whole transaction. */
  get retry(): boolean {
    return this.conflict;
  }
}

/** A namespace admin operation (`admin().provision`, `admin().delete*`, `get*`) failed. */
export class ResourceError extends LdpError {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message, statusErrorKind(status));
  }
}


/**
 * A `…Secs` option: the server keeps it in whole seconds, so a fraction is
 * refused here instead of being rounded (`undefined` passes through).
 */
export function wholeSecs(name: string, value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isInteger(value) || value < 0) {
    throw new LdpError(`${name} must be whole seconds (a non-negative integer), got ${value}`, 'invalid');
  }
  return value;
}
