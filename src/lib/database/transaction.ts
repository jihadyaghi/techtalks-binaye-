import "server-only";
import pool from "@/lib/db";
import type {PoolConnection,RowDataPacket} from "mysql2/promise";

interface TransactionOptions {
  lock?: {
    name: string;
    timeoutSeconds: number;
  };
}
export class NamedLockTimeoutError extends Error {
  constructor(public readonly lockName: string) {
    super(`Could not acquire named lock: ${lockName}`);
    this.name = "NamedLockTimeoutError";
  }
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
    if (options.lock) {
      try {
        const [rows] = await connection.execute<
          (RowDataPacket & {
            acquired: number | null;
          })[]
        >(
          "SELECT GET_LOCK(?, ?) AS acquired",
          [
            options.lock.name,
            options.lock.timeoutSeconds,
          ]
        );
        const acquired = rows[0]?.acquired;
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
      } 
      catch (error) {
        if (!(error instanceof NamedLockTimeoutError)) {
          discardConnection = true;
        }

        throw error;
      }
    }
    try {
      await connection.beginTransaction();
      transactionStarted = true;
    } 
    catch (error) {
      discardConnection = true;
      throw error;
    }
    const result = await operation(connection);
    try {
      await connection.commit();
      transactionStarted = false;
    } 
    catch (error) {
      discardConnection = true;
      throw error;
    }
    return result;
  } 
  catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        discardConnection = true;
        console.error("Database transaction rollback failed:", rollbackError);
      }
    }
    throw error;
  } 
  finally {
    if (lockAcquired && options.lock && !discardConnection) {
      try {
        const [rows] = await connection.execute<(RowDataPacket & {released: number | null;})[]>(
          "SELECT RELEASE_LOCK(?) AS released",
          [options.lock.name]
        );
        if (rows[0]?.released !== 1) {
          discardConnection = true;
          console.error("Failed to release named lock:", options.lock.name);
        }
      } catch (error) {
        discardConnection = true;
        console.error("Database named lock release failed:", error);
      }
    }
    if (discardConnection) {
      connection.destroy();
    } 
    else {
      connection.release();
    }
  }
}