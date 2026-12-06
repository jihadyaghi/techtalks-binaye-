import "server-only";
const RESPONSE_HEADERS = {
  "Cache-Control": "private, no-store",
};

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string,
    public details?: unknown,
    public fieldErrors?: Record<string, string>
  ) {
    super(message);
    this.name = "HttpError";
  }
}
export function jsonOk<T>(
  data: T,
  status = 200,
  message?: string
): Response {
  return Response.json(
    {
      success: true,
      data,
      ...(message ? { message } : {}),
    },
    {
      status,
      headers: RESPONSE_HEADERS,
    }
  );
}
export function jsonError(error: unknown): Response {
  if (error instanceof HttpError) {
    return Response.json(
      {
        success: false,
        error: {
          message: error.message,
          code: error.code,
          ...(error.fieldErrors
            ? { fieldErrors: error.fieldErrors }
            : {}),
          ...(error.details !== undefined
            ? { details: error.details }
            : {}),
        },
      },
      {
        status: error.status,
        headers: RESPONSE_HEADERS,
      }
    );
  }
  console.error("[api] unexpected error", error);
  return Response.json(
    {
      success: false,
      error: {
        message:
          "Something went wrong on our side. Please try again.",
        code: "SERVER_ERROR",
      },
    },
    {
      status: 500,
      headers: RESPONSE_HEADERS,
    }
  );
}
export async function readJson(
  request: Request
): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new HttpError(
      400,
      "The request body must be valid JSON.",
      "INVALID_JSON"
    );
  }
}
export function requirePathId(
  value: string,
  label: string
): string {
  if (
    !/^[1-9]\d{0,19}$/.test(value) ||
    BigInt(value) > BigInt("18446744073709551615")
  ) {
    throw new HttpError(
      404,
      `${label} not found.`,
      "NOT_FOUND"
    );
  }
  return value;
}