import { apiError } from "./responses";

type JsonParseResult = | {success: true; data: unknown;} | {success: false; response: Response;};
export async function parseJsonBody(request: Request): Promise<JsonParseResult> {
  try {
    return {
      success: true,
      data: await request.json(),
    };
  } 
  catch {
    return {
      success: false,
      response: apiError("INVALID_JSON", "Invalid JSON request body", 400),
    };
  }
}