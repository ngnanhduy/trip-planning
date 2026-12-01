import type { BackendMode } from '../config';
import type { Row, TableName, Tables } from './schema';

/**
 * Storage adapter. Every implementation works on generic rows so the
 * app does not care whether data lives in the database or localStorage.
 */
export interface Backend {
  readonly mode: BackendMode;
  readAll(): Promise<Tables>;
  insert(table: TableName, row: Row): Promise<void>;
  /** Updates the row with the same `id`. */
  update(table: TableName, row: Row): Promise<void>;
  /** Deletes rows by id (and cascaded child rows, see CASCADE). */
  remove(table: TableName, ids: string[]): Promise<void>;
  /** Stores a photo and returns its URL. Absent when the backend can't store files. */
  uploadImage?(image: Blob): Promise<string>;
}
