// One way to call the building APIs from the browser, with consistent error handling:
// 401 -> back to sign-in, 403/404/409/422/500 -> ApiRequestError with a readable message.

export class ApiRequestError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

type Envelope<T> = {
  success?: boolean;
  data?: T;
  message?: string;
  error?: {
    message?: string;
    code?: string;
    fieldErrors?: Record<string, string>;
    details?: {
      field: string;
      message: string;
    }[];
  } | string;
};

const FALLBACK: Record<number, string> = {
  401: "Your session has ended. Please sign in again.",
  403: "You don't have permission to do this.",
  404: "We couldn't find what you were looking for.",
  409: "This conflicts with existing data.",
  422: "Please fix the highlighted fields.",
  500: "Something went wrong on our side. Please try again.",
};

export async function apiRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      cache: "no-store",
      headers: { "content-type": "application/json", ...init.headers },
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiRequestError(0, "Can't reach the server. Check your connection and try again.");
  }

  if (response.status === 401) {
    // Full page load on purpose: the session is gone, so client state must be dropped.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = `/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`;
    throw new ApiRequestError(401, FALLBACK[401], "UNAUTHENTICATED");
  }

  const body = (await response.json().catch(() => ({}))) as Envelope<T>;
  if (!response.ok || body.success !== true) {
  const error =
    typeof body.error === "object" && body.error !== null
      ? body.error
      : undefined;

  const fieldErrors: Record<string, string> = {
    ...error?.fieldErrors,
  };

  const fieldMap: Record<string, string> = {
    apartment_number: "apartmentNumber",
    floor_number: "floorNumber",
  };

  if (Array.isArray(error?.details)) {
    for (const detail of error.details) {
      const field = fieldMap[detail.field];

      if (field && !fieldErrors[field]) {
        fieldErrors[field] = detail.message;
      }
    }
  }

  throw new ApiRequestError(
    response.status,
    error?.message ??
      FALLBACK[response.status] ??
      FALLBACK[500],
    error?.code,
    fieldErrors
  );
}
  return body.data as T;
}

export function errorMessage(error: unknown, fallback = FALLBACK[500]): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
