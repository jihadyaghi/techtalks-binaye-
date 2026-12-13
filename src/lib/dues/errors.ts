import "server-only";
import { HttpError } from "@/lib/http";

export class DuesError extends HttpError {
  constructor(status: number, message: string, code: string, details?: unknown, fieldErrors?: Record<string, string>) {
    super(status, message, code, details, fieldErrors);
    this.name = "DuesError";
  }
}
