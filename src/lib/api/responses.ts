export interface ApiErrorDetail {
  field: string;
  message: string;
}
export function apiSuccess<T>(message: string, data: T, status = 200): Response {
  return Response.json(
    {
      success: true,
      message,
      data,
    },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  );
}
export function apiError(code: string, message: string, status: number, details?: ApiErrorDetail[]): Response {
  return Response.json(
    {
      success: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  );
}