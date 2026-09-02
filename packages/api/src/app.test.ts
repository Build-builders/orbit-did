import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import * as sdk from "@acta-team/orbit-did";
import { DidErrorCode, DidStellarError } from "@acta-team/orbit-did";
import { createApp } from "./app.js";

vi.mock("@acta-team/orbit-did", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@acta-team/orbit-did")>();
  return {
    ...actual,
    resolveDidStellar: vi.fn(),
    resolveDidStellarMetadata: vi.fn(),
    prepareRegisterTransaction: vi.fn(),
    prepareUpdateTransaction: vi.fn(),
    prepareTransferControllerTransaction: vi.fn(),
    prepareDeactivateTransaction: vi.fn(),
    submitTransaction: vi.fn(),
    verifyAuthenticationResponse: vi.fn(),
  };
});

const app = createApp();
const DID = "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi";

afterEach(() => {
  vi.clearAllMocks();
});

describe("GET /health", () => {
  it("returns ok", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("allows cross-origin requests (no-auth, trust-minimized API)", async () => {
    const res = await request(app).get("/health").set("Origin", "https://example.com");
    expect(res.headers["access-control-allow-origin"]).toBe("*");
  });
});

describe("GET /1.0/identifiers/:did", () => {
  it("200s with the resolution result on success", async () => {
    vi.mocked(sdk.resolveDidStellar).mockResolvedValue({
      didDocument: { id: DID },
      didDocumentMetadata: { versionId: "1" },
      didResolutionMetadata: { contentType: "application/json" },
    });

    const res = await request(app).get(`/1.0/identifiers/${DID}`);

    expect(res.status).toBe(200);
    expect(res.body.didDocument).toEqual({ id: DID });
  });

  it("404s when didDocument is null (notFound)", async () => {
    vi.mocked(sdk.resolveDidStellar).mockResolvedValue({
      didDocument: null,
      didDocumentMetadata: {},
      didResolutionMetadata: { error: "notFound" },
    });

    const res = await request(app).get(`/1.0/identifiers/${DID}`);

    expect(res.status).toBe(404);
  });

  it("400s for a malformed DID", async () => {
    vi.mocked(sdk.resolveDidStellar).mockRejectedValue(
      new DidStellarError(DidErrorCode.INVALID_DID, "Invalid did:stellar identifier")
    );

    const res = await request(app).get("/1.0/identifiers/not-a-did");

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("invalidDid");
  });

  it("500s on an internal/unexpected error", async () => {
    vi.mocked(sdk.resolveDidStellar).mockRejectedValue(new Error("boom"));

    const res = await request(app).get(`/1.0/identifiers/${DID}`);

    expect(res.status).toBe(500);
    expect(res.body.code).toBe("internalError");
  });
});

describe("GET /1.0/identifiers/:did/metadata", () => {
  it("200s with metadata only", async () => {
    vi.mocked(sdk.resolveDidStellarMetadata).mockResolvedValue({
      didDocumentMetadata: { versionId: "1" },
      didResolutionMetadata: { contentType: "application/json" },
    });

    const res = await request(app).get(`/1.0/identifiers/${DID}/metadata`);

    expect(res.status).toBe(200);
    expect(res.body.didDocumentMetadata).toEqual({ versionId: "1" });
  });

  it("404s when not found", async () => {
    vi.mocked(sdk.resolveDidStellarMetadata).mockResolvedValue({
      didDocumentMetadata: {},
      didResolutionMetadata: { error: "notFound" },
    });

    const res = await request(app).get(`/1.0/identifiers/${DID}/metadata`);
    expect(res.status).toBe(404);
  });
});

describe("POST /1.0/register", () => {
  const validBody = {
    controller: "GBZC6Y2Y7Q3ZQ2Y4QZJ2XZ3Z5YXZ6Z7Z2Y4QZJ2XZ3Z5YXZ6Z7Z2Y4",
    network: "testnet",
    fragment: "znfxngsh46vkyqu6inrx4omphi",
  };

  it("200s with unsigned XDR on success", async () => {
    vi.mocked(sdk.prepareRegisterTransaction).mockResolvedValue({ xdr: "FAKEXDR", network: "testnet" });

    const res = await request(app).post("/1.0/register").send(validBody);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ xdr: "FAKEXDR", network: "testnet" });
  });

  it("400s when a required field is missing", async () => {
    const res = await request(app).post("/1.0/register").send({ network: "testnet", fragment: "znfxngsh46vkyqu6inrx4omphi" });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("invalidDid");
    expect(sdk.prepareRegisterTransaction).not.toHaveBeenCalled();
  });

  it("400s for an invalid network/fragment", async () => {
    const res = await request(app).post("/1.0/register").send({ ...validBody, network: "mainnet" });
    expect(res.status).toBe(400);
  });
});

describe("POST /1.0/update", () => {
  const validBody = {
    did: DID,
    record: {
      controller: "GBZC6Y2Y7Q3ZQ2Y4QZJ2XZ3Z5YXZ6Z7Z2Y4QZJ2XZ3Z5YXZ6Z7Z2Y4",
      version: 2,
      createdAt: 1700000000,
      updatedAt: 1700000500,
      deactivated: false,
    },
  };

  it("200s with unsigned XDR on success", async () => {
    vi.mocked(sdk.prepareUpdateTransaction).mockResolvedValue({ xdr: "FAKEXDR", network: "testnet" });

    const res = await request(app).post("/1.0/update").send(validBody);

    expect(res.status).toBe(200);
  });

  it("400s when record is missing", async () => {
    const res = await request(app).post("/1.0/update").send({ did: DID });
    expect(res.status).toBe(400);
  });

  it("404s when the DID doesn't exist", async () => {
    vi.mocked(sdk.prepareUpdateTransaction).mockRejectedValue(
      new DidStellarError(DidErrorCode.NOT_FOUND, "No DID record found")
    );

    const res = await request(app).post("/1.0/update").send(validBody);
    expect(res.status).toBe(404);
  });
});

describe("POST /1.0/transfer-controller", () => {
  it("200s with unsigned XDR on success", async () => {
    vi.mocked(sdk.prepareTransferControllerTransaction).mockResolvedValue({ xdr: "FAKEXDR", network: "testnet" });

    const res = await request(app)
      .post("/1.0/transfer-controller")
      .send({ did: DID, newController: "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ" });

    expect(res.status).toBe(200);
  });

  it("400s when newController is missing", async () => {
    const res = await request(app).post("/1.0/transfer-controller").send({ did: DID });
    expect(res.status).toBe(400);
  });
});

describe("POST /1.0/deactivate", () => {
  it("200s with unsigned XDR on success", async () => {
    vi.mocked(sdk.prepareDeactivateTransaction).mockResolvedValue({ xdr: "FAKEXDR", network: "testnet" });

    const res = await request(app).post("/1.0/deactivate").send({ did: DID });

    expect(res.status).toBe(200);
  });

  it("400s when did is missing", async () => {
    const res = await request(app).post("/1.0/deactivate").send({});
    expect(res.status).toBe(400);
  });
});

describe("POST /1.0/submit", () => {
  it("200s with the transaction result on success", async () => {
    vi.mocked(sdk.submitTransaction).mockResolvedValue({ status: "PENDING", hash: "abc123", latestLedger: 100 });

    const res = await request(app).post("/1.0/submit").send({ signedXdr: "FAKEXDR", network: "testnet" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "PENDING", hash: "abc123", latestLedger: 100 });
  });

  it("400s for malformed XDR", async () => {
    vi.mocked(sdk.submitTransaction).mockRejectedValue(
      new DidStellarError(DidErrorCode.INVALID_DID, "Malformed transaction XDR")
    );

    const res = await request(app).post("/1.0/submit").send({ signedXdr: "not-xdr", network: "testnet" });

    expect(res.status).toBe(400);
  });

  it("500s on a submission failure", async () => {
    vi.mocked(sdk.submitTransaction).mockRejectedValue(new Error("network unreachable"));

    const res = await request(app).post("/1.0/submit").send({ signedXdr: "FAKEXDR", network: "testnet" });

    expect(res.status).toBe(500);
  });
});

describe("POST /1.0/auth/challenge", () => {
  it("200s with a fresh challenge", async () => {
    const res = await request(app).post("/1.0/auth/challenge").send({ did: DID });

    expect(res.status).toBe(200);
    expect(res.body.did).toBe(DID);
    expect(typeof res.body.nonce).toBe("string");
    expect(res.body.expiresAt - res.body.issuedAt).toBe(300);
    expect(res.body.domain).toBeUndefined();
  });

  it("honors domain and ttlSeconds", async () => {
    const res = await request(app)
      .post("/1.0/auth/challenge")
      .send({ did: DID, domain: "example.com", ttlSeconds: 60 });

    expect(res.status).toBe(200);
    expect(res.body.domain).toBe("example.com");
    expect(res.body.expiresAt - res.body.issuedAt).toBe(60);
  });

  it("400s when did is missing", async () => {
    const res = await request(app).post("/1.0/auth/challenge").send({});
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("invalidDid");
  });
});

describe("POST /1.0/auth/verify", () => {
  const challengeBody = { did: DID, nonce: "abc", issuedAt: 1_700_000_000, expiresAt: 1_700_000_300 };

  it("200s with the verification result on success", async () => {
    vi.mocked(sdk.verifyAuthenticationResponse).mockResolvedValue({
      verified: true,
      did: DID,
      controller: "GBZC6Y2Y7Q3ZQ2Y4QZJ2XZ3Z5YXZ6Z7Z2Y4QZJ2XZ3Z5YXZ6Z7Z2Y4",
    });

    const res = await request(app)
      .post("/1.0/auth/verify")
      .send({ ...challengeBody, signature: "FAKESIG" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      verified: true,
      did: DID,
      controller: "GBZC6Y2Y7Q3ZQ2Y4QZJ2XZ3Z5YXZ6Z7Z2Y4QZJ2XZ3Z5YXZ6Z7Z2Y4",
    });
  });

  it("400s when a required field is missing", async () => {
    const res = await request(app).post("/1.0/auth/verify").send({ did: DID });
    expect(res.status).toBe(400);
    expect(sdk.verifyAuthenticationResponse).not.toHaveBeenCalled();
  });

  it("401s for an invalid signature", async () => {
    vi.mocked(sdk.verifyAuthenticationResponse).mockRejectedValue(
      new DidStellarError(DidErrorCode.INVALID_SIGNATURE, "Signature does not match")
    );

    const res = await request(app)
      .post("/1.0/auth/verify")
      .send({ ...challengeBody, signature: "BADSIG" });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe("invalidSignature");
  });

  it("401s for an expired challenge", async () => {
    vi.mocked(sdk.verifyAuthenticationResponse).mockRejectedValue(
      new DidStellarError(DidErrorCode.CHALLENGE_EXPIRED, "Challenge has expired")
    );

    const res = await request(app)
      .post("/1.0/auth/verify")
      .send({ ...challengeBody, signature: "FAKESIG" });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe("challengeExpired");
  });
});

describe("malformed request body", () => {
  it("400s instead of 500ing when the JSON body can't be parsed", async () => {
    const res = await request(app)
      .post("/1.0/register")
      .set("Content-Type", "application/json")
      .send("{not valid json");

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("invalidDid");
  });
});

describe("GET /docs and /openapi.json", () => {
  it("serves the Swagger UI", async () => {
    const res = await request(app).get("/docs/");
    expect(res.status).toBe(200);
    expect(res.text).toContain("swagger-ui");
  });

  it("serves the raw OpenAPI document", async () => {
    const res = await request(app).get("/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.paths).toHaveProperty("/1.0/register");
  });
});
