// Share Management errors use the shared API response shape (src/lib/http.ts).
import "server-only";
import { HttpError } from "@/lib/http";

export class ShareError extends HttpError {
  constructor(status: number, message: string, code: string, details?: unknown) {
    super(status, message, code, details);
  }
}
