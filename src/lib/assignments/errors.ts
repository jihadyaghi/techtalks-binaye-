// A small error type so API routes can turn problems into clear JSON responses.

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

export function toErrorResponse(err: unknown): Response {
  if (err instanceof ApiError) {
    return Response.json(
      { message: err.message, ...(err.fieldErrors ? { errors: err.fieldErrors } : {}) },
      { status: err.status },
    );
  }
  console.error("[assignments] unexpected error", err);
  return Response.json({ message: "Something went wrong. Please try again." }, { status: 500 });
}
