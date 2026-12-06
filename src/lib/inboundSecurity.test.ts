import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  UnmatchedIngestError,
  WebhookSecretError,
  resolveIngestUserId,
  verifyInboundSignature,
} from "./inboundSecurity.ts";

const headers = { id: "msg", timestamp: "100", signature: "v1" };

describe("inbound webhook verification", () => {
  it("rejects when the secret is unset and does not verify", () => {
    let called = false;
    assert.throws(
      () =>
        verifyInboundSignature({
          secret: undefined,
          payload: "{}",
          headers,
          verify: () => {
            called = true;
          },
        }),
      WebhookSecretError,
    );
    assert.equal(called, false);
  });

  it("rejects a blank secret", () => {
    assert.throws(
      () =>
        verifyInboundSignature({
          secret: "   ",
          payload: "{}",
          headers,
          verify: () => {
            throw new Error("verify should not run");
          },
        }),
      WebhookSecretError,
    );
  });

  it("always verifies when a secret is present", () => {
    let seen: string | undefined;
    verifyInboundSignature({
      secret: "test-webhook-secret",
      payload: "{}",
      headers,
      verify: (args) => {
        seen = args.webhookSecret;
        assert.equal(args.headers.signature, "v1");
      },
    });
    assert.equal(seen, "test-webhook-secret");
  });

  it("propagates a failed signature check", () => {
    assert.throws(
      () =>
        verifyInboundSignature({
          secret: "test-webhook-secret",
          payload: "{}",
          headers,
          verify: () => {
            throw new Error("Invalid webhook signature");
          },
        }),
      /Invalid webhook signature/,
    );
  });
});

describe("ingest user match", () => {
  it("rejects when no user is configured and does not query profiles", async () => {
    let lookups = 0;
    await assert.rejects(
      () =>
        resolveIngestUserId(undefined, async () => {
          lookups += 1;
          return "first-profile";
        }),
      UnmatchedIngestError,
    );
    assert.equal(lookups, 0);
  });

  it("rejects a blank configured user without a profile query", async () => {
    let lookups = 0;
    await assert.rejects(
      () =>
        resolveIngestUserId("  ", async () => {
          lookups += 1;
          return "first-profile";
        }),
      UnmatchedIngestError,
    );
    assert.equal(lookups, 0);
  });

  it("rejects when the configured user has no profile", async () => {
    const seen: string[] = [];
    await assert.rejects(
      () =>
        resolveIngestUserId("user-1", async (userId) => {
          seen.push(userId);
          return null;
        }),
      UnmatchedIngestError,
    );
    assert.deepEqual(seen, ["user-1"]);
  });

  it("rejects when the profile id is a different user", async () => {
    await assert.rejects(
      () => resolveIngestUserId("user-1", async () => "someone-else"),
      UnmatchedIngestError,
    );
  });

  it("returns the matched user id", async () => {
    const id = await resolveIngestUserId("user-1", async () => "user-1");
    assert.equal(id, "user-1");
  });
});

describe("inbound email route", () => {
  const source = readFileSync(new URL("../../api/inbound-email.ts", import.meta.url), "utf8");

  it("does not skip signature verification outside production", () => {
    assert.equal(source.includes("VERCEL_ENV"), false);
    assert.equal(source.includes("verifyInboundSignature"), true);
  });

  it("does not fall back to the first profile", () => {
    assert.equal(/from\("profiles"\)[\s\S]{0,200}limit\(1\)/.test(source), false);
    assert.equal(source.includes("resolveIngestUserId"), true);
  });
});
