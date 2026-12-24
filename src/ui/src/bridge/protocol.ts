export const BRIDGE_PROTOCOL_VERSION = '1.0' as const;

export type BridgeMessageKind = 'request' | 'response' | 'event';

export interface BridgeError {
  code: string;
  message: string;
}

export interface BridgeEnvelope<TPayload = unknown> {
  protocolVersion: string;
  id: string;
  kind: BridgeMessageKind;
  type: string;
  payload?: TPayload;
  error?: BridgeError;
}

export interface PingPayload {
  clientTimestampUtc?: string;
  note?: string;
}

export interface PongPayload {
  message: string;
  protocolVersion: string;
  hostVersion: string;
  runtime: string;
  serverTimestampUtc: string;
  echo?: string;
}

export interface PingResult {
  pong: PongPayload;
  latencyMs: number;
}

export type SchemaObjectKind = 'table' | 'view';

export interface ColumnSchema {
  name: string;
  dataType: string;
  isNullable: boolean;
  isPrimaryKey: boolean;
  primaryKeyOrdinal?: number | null;
  isForeignKey: boolean;
  isUnique: boolean;
  ordinal: number;
  defaultValue?: string | null;
  comment?: string | null;
}

export interface ForeignKeyRelation {
  name: string;
  sourceObjectId: string;
  sourceSchema: string;
  sourceTable: string;
  sourceColumns: string[];
  targetObjectId: string;
  targetSchema: string;
  targetTable: string;
  targetColumns: string[];
  isNullable: boolean;
  onDelete?: string | null;
  onUpdate?: string | null;
}

export interface IndexSchema {
  name: string;
  columns: string[];
  isUnique: boolean;
  isPrimaryKey: boolean;
}

export interface SchemaWarning {
  code: string;
  message: string;
  objectId?: string | null;
}

export interface SchemaObject {
  id: string;
  schema: string;
  name: string;
  kind: SchemaObjectKind;
  columns: ColumnSchema[];
  foreignKeys: ForeignKeyRelation[];
  indexes: IndexSchema[];
  viewSql?: string | null;
  comment?: string | null;
}

export interface DatabaseSchema {
  name: string;
  engine: string;
  sourceLabel: string;
  schemaVersion?: string | null;
  loadedAtUtc: string;
  objects: SchemaObject[];
  warnings: SchemaWarning[];
}

export interface RecentConnectionEntry {
  id: string;
  displayName: string;
  engine: string;
  targetPath: string;
  lastOpenedUtc: string;
  existsOnDisk?: boolean;
}

export interface OpenSqlitePathPayload {
  path: string;
}

export interface SqliteOpenedPayload {
  schema: DatabaseSchema;
  recentEntry?: RecentConnectionEntry | null;
}

export interface SqliteCancelledPayload {
  cancelled: boolean;
}

export interface RecentsListedPayload {
  items: RecentConnectionEntry[];
}

export interface RemoveRecentPayload {
  id: string;
}

export interface RecentsRemovedPayload {
  id: string;
  removed: boolean;
}

export function isBridgeEnvelope(value: unknown): value is BridgeEnvelope {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.protocolVersion !== 'string' ||
    typeof candidate.id !== 'string' ||
    typeof candidate.type !== 'string'
  ) {
    return false;
  }

  if (
    candidate.kind !== 'request' &&
    candidate.kind !== 'response' &&
    candidate.kind !== 'event'
  ) {
    return false;
  }

  if (candidate.error !== undefined) {
    if (typeof candidate.error !== 'object' || candidate.error === null) {
      return false;
    }

    const err = candidate.error as Record<string, unknown>;
    if (typeof err.code !== 'string' || typeof err.message !== 'string') {
      return false;
    }
  }

  return true;
}

export function isPongPayload(value: unknown): value is PongPayload {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.message === 'string' &&
    typeof candidate.protocolVersion === 'string' &&
    typeof candidate.hostVersion === 'string' &&
    typeof candidate.runtime === 'string' &&
    typeof candidate.serverTimestampUtc === 'string' &&
    (candidate.echo === undefined || typeof candidate.echo === 'string')
  );
}

export function isDatabaseSchema(value: unknown): value is DatabaseSchema {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.name === 'string' &&
    typeof candidate.engine === 'string' &&
    typeof candidate.sourceLabel === 'string' &&
    typeof candidate.loadedAtUtc === 'string' &&
    Array.isArray(candidate.objects) &&
    Array.isArray(candidate.warnings)
  );
}

export function isSqliteOpenedPayload(value: unknown): value is SqliteOpenedPayload {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return isDatabaseSchema(candidate.schema);
}

export function isSqliteCancelledPayload(value: unknown): value is SqliteCancelledPayload {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  return (value as Record<string, unknown>).cancelled === true;
}

export function isRecentsListedPayload(value: unknown): value is RecentsListedPayload {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  if (!Array.isArray(candidate.items)) {
    return false;
  }

  return candidate.items.every((item) => {
    if (typeof item !== 'object' || item === null) {
      return false;
    }

    const entry = item as Record<string, unknown>;
    return (
      typeof entry.id === 'string' &&
      typeof entry.displayName === 'string' &&
      typeof entry.engine === 'string' &&
      typeof entry.targetPath === 'string' &&
      typeof entry.lastOpenedUtc === 'string'
    );
  });
}

export function isRecentsRemovedPayload(value: unknown): value is RecentsRemovedPayload {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return typeof candidate.id === 'string' && typeof candidate.removed === 'boolean';
}
