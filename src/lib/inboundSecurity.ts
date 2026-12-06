export class WebhookSecretError extends Error {
  constructor() {
    super("Webhook secret is not set");
    this.name = "WebhookSecretError";
  }
}

export class UnmatchedIngestError extends Error {
  constructor() {
    super("No matching user for this ingest");
    this.name = "UnmatchedIngestError";
  }
}

export interface WebhookSignatureHeaders {
  id: string;
  timestamp: string;
  signature: string;
}

export interface WebhookVerification {
  payload: string;
  headers: WebhookSignatureHeaders;
  webhookSecret: string;
}

/**
 * Verify an inbound webhook signature.
 * The deployment environment is not consulted: a missing secret is always a rejection.
 */
export function verifyInboundSignature(input: {
  secret: string | undefined | null;
  payload: string;
  headers: WebhookSignatureHeaders;
  verify: (args: WebhookVerification) => void;
}): void {
  const webhookSecret = input.secret?.trim() ?? "";
  if (!webhookSecret) throw new WebhookSecretError();
  input.verify({
    payload: input.payload,
    headers: input.headers,
    webhookSecret,
  });
}

/**
 * Resolve the profile that owns an inbound ingest.
 * There is no fallback when nothing matches: callers must reject the ingest.
 */
export async function resolveIngestUserId(
  configuredUserId: string | undefined | null,
  findProfileId: (userId: string) => Promise<string | null>,
): Promise<string> {
  const userId = configuredUserId?.trim() ?? "";
  if (!userId) throw new UnmatchedIngestError();
  const found = (await findProfileId(userId))?.trim() ?? "";
  if (!found || found !== userId) throw new UnmatchedIngestError();
  return found;
}
