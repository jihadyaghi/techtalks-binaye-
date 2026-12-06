
import "server-only";

import pool from "@/lib/db";

import type {
  PoolConnection,
  RowDataPacket,
} from "mysql2/promise";

interface TransactionOptions {
  lock?: {
    name: string;
    timeoutSeconds: number;
  };
}

type NamedLockResult = number | string | null;

export class NamedLockTimeoutError extends Error {
  constructor(public readonly lockName: string) {
    super(`Could not acquire named lock: ${lockName}`);

    this.name = "NamedLockTimeoutError";
  }
}

// Normalize MySQL named lock results without
// treating NULL or undefined as zero.
function normalizeNamedLockResult(
  value: NamedLockResult | undefined
): 0 | 1 | null {
  if (value === 1 || value === "1") {
    return 1;
  }

  if (value === 0 || value === "0") {
    return 0;
  }

  return null;
}

export async function withTransaction<T>(
  operation: (connection: PoolConnection) => Promise<T>,
  options: TransactionOptions = {}
): Promise<T> {
  const connection = await pool.getConnection();

  let lockAcquired = false;
  let transactionStarted = false;
  let discardConnection = false;

  try {
    // ============================================
    // Acquire optional named lock
    // ============================================

    if (options.lock) {
      try {
        const [rows] = await connection.execute<
          (RowDataPacket & {
            acquired: NamedLockResult;
          })[]
        >(
          "SELECT GET_LOCK(?, ?) AS acquired",
          [
            options.lock.name,
            options.lock.timeoutSeconds,
          ]
        );

        const acquired = normalizeNamedLockResult(
          rows[0]?.acquired
        );

        if (acquired === 0) {
          throw new NamedLockTimeoutError(
            options.lock.name
          );
        }

        if (acquired !== 1) {
          throw new Error(
            "Failed to acquire database named lock"
          );
        }

        lockAcquired = true;
      } catch (error) {
        if (!(error instanceof NamedLockTimeoutError)) {
          discardConnection = true;
        }

        throw error;
      }
    }

    // ============================================
    // Start transaction
    // ============================================

    try {
      await connection.beginTransaction();

      transactionStarted = true;
    } catch (error) {
      discardConnection = true;

      throw error;
    }

    // ============================================
    // Execute database operation
    // ============================================

    const result = await operation(connection);

    // ============================================
    // Commit transaction
    // ============================================

    try {
      await connection.commit();

      transactionStarted = false;
    } catch (error) {
      discardConnection = true;

      throw error;
    }

    return result;
  } catch (error) {
    // ============================================
    // Rollback on failure
    // ============================================

    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        discardConnection = true;

        console.error(
          "Database transaction rollback failed:",
          rollbackError
        );
      }
    }

    throw error;
  } finally {
    // ============================================
    // Release named lock
    // ============================================

    if (
      lockAcquired &&
      options.lock &&
      !discardConnection
    ) {
      try {
        const [rows] = await connection.execute<
          (RowDataPacket & {
            released: NamedLockResult;
          })[]
        >(
          "SELECT RELEASE_LOCK(?) AS released",
          [options.lock.name]
        );

        const released = normalizeNamedLockResult(
          rows[0]?.released
        );

        if (released !== 1) {
          discardConnection = true;
          console.error(
            "Failed to release named lock:",
            options.lock.name
          );
        }
      } 
      catch (error) {
        discardConnection = true;
        console.error("Database named lock release failed:", error);
      }
    }
    if (discardConnection) {
      connection.destroy();
    } else {
      connection.release();
    }
  }
}
