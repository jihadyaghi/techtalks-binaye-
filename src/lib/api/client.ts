
export interface ApiErrorDetail {
  field: string;
  message: string;
}
export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
}
export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}
export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: ApiErrorDetail[]
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}
export async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (typeof options.body === "string") {
    headers.set("Content-Type", "application/json");
  }
  let response: Response;
  try {
    response = await fetch(endpoint, {
      ...options,
      headers,
      credentials: "same-origin",
      cache: "no-store",
    });
  } 
  catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    throw new ApiClientError("NETWORK_ERROR", "Unable to connect to the server. Please try again.", 0);
  }
  let payload: ApiSuccessResponse<T> | ApiErrorResponse;
  try {
    payload = await response.json();
  } 
  catch {
    throw new ApiClientError("INVALID_RESPONSE", "The server returned an invalid response.", response.status);
  }
  if (!payload || typeof payload !== "object") {
    throw new ApiClientError("INVALID_RESPONSE", "The server returned an invalid response.", response.status);
  }
  if (!response.ok || payload.success !== true) {
    const error = payload.success === false ? payload.error : undefined;
    throw new ApiClientError(
      error?.code ?? "REQUEST_FAILED",
      error?.message ?? "Something went wrong. Please try again.",
      response.status,
      error?.details
    );
  }
  if (!("data" in payload)) {
    throw new ApiClientError("INVALID_RESPONSE", "The server response is missing data.", response.status);
  }
  return payload.data;
}
