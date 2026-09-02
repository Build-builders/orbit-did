import { afterEach, describe, expect, it, vi } from "vitest";
import { Keypair, rpc as SorobanRpc } from "@stellar/stellar-sdk";
import {
  createAuthenticationChallenge,
  encodeChallenge,
  signAuthenticationChallenge,
  verifyAuthenticationResponse,
} from "./proof-of-control.js";
import { buildDidStellar } from "./identifier.js";
import { DidStellarError } from "./errors.js";
import { fakeDidRecordScVal, fakeSimulationError, fakeSimulationSuccess, TEST_FRAGMENT } from "./test-utils.js";

const did = buildDidStellar("testnet", TEST_FRAGMENT);
const controllerKeypair = Keypair.random();

function mockController(overrides: { deactivated?: boolean } = {}) {
  vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction").mockResolvedValue(
    fakeSimulationSuccess(
      fakeDidRecordScVal({
        controller: controllerKeypair.publicKey(),
        version: 1,
        createdAt: 1_700_000_000,
        updatedAt: 1_700_000_000,
        deactivated: overrides.deactivated ?? false,
      })
    )
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createAuthenticationChallenge", () => {
  it("produces a fresh nonce and a TTL-based expiry", () => {
    const a = createAuthenticationChallenge(did);
    const b = createAuthenticationChallenge(did);

    expect(a.nonce).not.toBe(b.nonce);
    expect(a.expiresAt - a.issuedAt).toBe(300);
    expect(a.domain).toBeUndefined();
  });

  it("honors a custom ttlSeconds and domain", () => {
    const challenge = createAuthenticationChallenge(did, { ttlSeconds: 60, domain: "example.com" });
    expect(challenge.expiresAt - challenge.issuedAt).toBe(60);
    expect(challenge.domain).toBe("example.com");
  });

  it("rejects a non-positive ttlSeconds", () => {
    expect(() => createAuthenticationChallenge(did, { ttlSeconds: 0 })).toThrow(DidStellarError);
    expect(() => createAuthenticationChallenge(did, { ttlSeconds: -5 })).toThrow(DidStellarError);
  });
});

describe("verifyAuthenticationResponse", () => {
  it("verifies a correctly signed, unexpired challenge against the DID's controller", async () => {
    mockController();
    const challenge = createAuthenticationChallenge(did);
    const signature = signAuthenticationChallenge(challenge, controllerKeypair.secret());

    const result = await verifyAuthenticationResponse(challenge, signature);

    expect(result).toEqual({ verified: true, did, controller: controllerKeypair.publicKey() });
  });

  it("binds the domain into the signed payload — a signature for one domain doesn't verify for another", async () => {
    mockController();
    const challenge = createAuthenticationChallenge(did, { domain: "wallet.example" });
    const signature = signAuthenticationChallenge(challenge, controllerKeypair.secret());

    const tampered = { ...challenge, domain: "attacker.example" };

    await expect(verifyAuthenticationResponse(tampered, signature)).rejects.toThrow(DidStellarError);
  });

  it("rejects a signature from a keypair that isn't the DID's controller", async () => {
    mockController();
    const challenge = createAuthenticationChallenge(did);
    const impostor = Keypair.random();
    const signature = signAuthenticationChallenge(challenge, impostor.secret());

    await expect(verifyAuthenticationResponse(challenge, signature)).rejects.toMatchObject({
      code: "invalidSignature",
    });
  });

  it("rejects a malformed/garbage signature instead of throwing an unhandled error", async () => {
    mockController();
    const challenge = createAuthenticationChallenge(did);

    await expect(verifyAuthenticationResponse(challenge, "not-base64!!")).rejects.toMatchObject({
      code: "invalidSignature",
    });
  });

  it("rejects an expired challenge", async () => {
    mockController();
    const challenge = createAuthenticationChallenge(did, { ttlSeconds: 1 });
    challenge.expiresAt = Math.floor(Date.now() / 1000) - 10;
    const signature = signAuthenticationChallenge(challenge, controllerKeypair.secret());

    await expect(verifyAuthenticationResponse(challenge, signature)).rejects.toMatchObject({
      code: "challengeExpired",
    });
  });

  it("rejects a challenge issued too far in the future", async () => {
    mockController();
    const challenge = createAuthenticationChallenge(did);
    challenge.issuedAt = Math.floor(Date.now() / 1000) + 3600;
    const signature = signAuthenticationChallenge(challenge, controllerKeypair.secret());

    await expect(verifyAuthenticationResponse(challenge, signature)).rejects.toMatchObject({
      code: "challengeExpired",
    });
  });

  it("rejects a challenge for a deactivated DID", async () => {
    mockController({ deactivated: true });
    const challenge = createAuthenticationChallenge(did);
    const signature = signAuthenticationChallenge(challenge, controllerKeypair.secret());

    await expect(verifyAuthenticationResponse(challenge, signature)).rejects.toMatchObject({
      code: "alreadyDeactivated",
    });
  });

  it("rejects a challenge for a DID that doesn't exist", async () => {
    vi.spyOn(SorobanRpc.Server.prototype, "simulateTransaction").mockResolvedValue(
      fakeSimulationError("HostError: Error(Contract, #2)")
    );
    const challenge = createAuthenticationChallenge(did);
    const signature = signAuthenticationChallenge(challenge, controllerKeypair.secret());

    await expect(verifyAuthenticationResponse(challenge, signature)).rejects.toMatchObject({
      code: "notFound",
    });
  });
});

describe("encodeChallenge", () => {
  it("is deterministic for identical challenges", () => {
    const challenge = createAuthenticationChallenge(did);
    expect(encodeChallenge(challenge)).toEqual(encodeChallenge({ ...challenge }));
  });

  it("differs when any field changes", () => {
    const challenge = createAuthenticationChallenge(did);
    const withDifferentNonce = { ...challenge, nonce: "different-nonce" };
    expect(encodeChallenge(challenge)).not.toEqual(encodeChallenge(withDifferentNonce));
  });
});
