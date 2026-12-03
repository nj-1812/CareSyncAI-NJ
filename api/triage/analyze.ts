import { analyzeSymptoms, TriageValidationError, type TriageRequest } from "../../src/shared/clinical.js";
import { error, json, readJson } from "../_lib/http.js";

export async function POST(request: Request): Promise<Response> {
  const body = await readJson<TriageRequest>(request);
  if (!body) return error(400, "invalid_json", "Request body must be JSON.");
  try {
    return json({ ...analyzeSymptoms(body), engine: "CareSync triage rules (server)" });
  } catch (e) {
    if (e instanceof TriageValidationError) return error(400, "invalid_request", e.message);
    console.error("[api/triage] unexpected error", e);
    return error(500, "internal_error", "Triage analysis failed.");
  }
}
