/**
 * OpenAPI 3.0 spec for orbit.acta.build, served at GET /docs via Swagger UI
 * and the raw document at GET /openapi.json. Keep in sync with
 * docs/reference/api-reference.md.
 */
export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "orbit.acta.build",
    version: "0.1.0",
    description:
      "Standalone HTTP resolver for did:stellar. DIF Universal Resolver endpoint plus lifecycle endpoints using a prepare/submit XDR pattern — this service never holds keys.",
  },
  servers: [{ url: "/" }],
  paths: {
    "/1.0/identifiers/{did}": {
      get: {
        summary: "Resolve a did:stellar identifier (DIF Universal Resolver)",
        parameters: [
          {
            name: "did",
            in: "path",
            required: true,
            schema: { type: "string" },
            example: "did:stellar:testnet:znfxngsh46vkyqu6inrx4omphi",
          },
        ],
        responses: {
          "200": { description: "Resolution succeeded (didDocument may be an empty tombstone if deactivated)" },
          "404": { description: "No DID record exists for this identifier" },
          "400": { description: "Malformed did:stellar identifier" },
          "406": { description: "Requested representation not supported" },
          "500": { description: "Internal or RPC error" },
        },
      },
    },
    "/1.0/identifiers/{did}/metadata": {
      get: {
        summary: "Lightweight metadata-only read (skips DID Document assembly)",
        parameters: [
          {
            name: "did",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "didDocumentMetadata + didResolutionMetadata" },
          "404": { description: "No DID record exists for this identifier" },
          "400": { description: "Malformed did:stellar identifier" },
        },
      },
    },
    "/1.0/register": {
      post: {
        summary: "Prepare an unsigned register(controller, fragment) transaction",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["controller", "network", "fragment"],
                properties: {
                  controller: { type: "string", description: "Stellar G... or C... address" },
                  network: { type: "string", enum: ["public", "testnet", "futurenet"] },
                  fragment: { type: "string", description: "16-64 char lowercase base32 (a-z2-7) lookup key" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "{ xdr, network } — unsigned transaction envelope, base64 XDR" },
          "400": { description: "Malformed input" },
          "409": { description: "A DID already exists at this fragment" },
        },
      },
    },
    "/1.0/update": {
      post: {
        summary: "Prepare an unsigned update(fragment, record) transaction",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["did", "record"],
                properties: {
                  did: { type: "string" },
                  record: {
                    type: "object",
                    required: ["controller", "version", "createdAt", "updatedAt", "deactivated"],
                    properties: {
                      controller: { type: "string" },
                      version: { type: "integer" },
                      createdAt: { type: "integer", description: "Unix seconds" },
                      updatedAt: { type: "integer", description: "Unix seconds" },
                      deactivated: { type: "boolean" },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "{ xdr, network }" },
          "400": { description: "Malformed input" },
          "403": { description: "Signer is not the current controller" },
          "404": { description: "DID does not exist" },
          "409": { description: "Version conflict" },
        },
      },
    },
    "/1.0/transfer-controller": {
      post: {
        summary: "Prepare an unsigned transfer_controller(fragment, new_controller) transaction",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["did", "newController"],
                properties: {
                  did: { type: "string" },
                  newController: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "{ xdr, network }" },
          "400": { description: "Malformed input" },
          "404": { description: "DID does not exist" },
        },
      },
    },
    "/1.0/deactivate": {
      post: {
        summary: "Prepare an unsigned deactivate(fragment) transaction",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["did"],
                properties: { did: { type: "string" } },
              },
            },
          },
        },
        responses: {
          "200": { description: "{ xdr, network }" },
          "400": { description: "Malformed input" },
          "404": { description: "DID does not exist" },
          "410": { description: "Already deactivated" },
        },
      },
    },
    "/1.0/auth/challenge": {
      post: {
        summary: "Issue a proof-of-control authentication challenge for a did:stellar identifier",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["did"],
                properties: {
                  did: { type: "string" },
                  domain: {
                    type: "string",
                    description: "Optional relying-party identifier bound into the signed payload",
                  },
                  ttlSeconds: { type: "integer", description: "Challenge validity window. Defaults to 300." },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "{ did, nonce, issuedAt, expiresAt, domain? } — sign this and POST it to /1.0/auth/verify" },
          "400": { description: "Malformed input" },
        },
      },
    },
    "/1.0/auth/verify": {
      post: {
        summary: "Verify a signed authentication challenge against the DID's current on-chain controller",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["did", "nonce", "issuedAt", "expiresAt", "signature"],
                properties: {
                  did: { type: "string" },
                  nonce: { type: "string" },
                  issuedAt: { type: "integer" },
                  expiresAt: { type: "integer" },
                  domain: { type: "string" },
                  signature: { type: "string", description: "Base64 Ed25519 signature over the encoded challenge" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "{ verified: true, did, controller }" },
          "400": { description: "Malformed input" },
          "401": { description: "Challenge expired, or signature doesn't match the DID's controller" },
          "404": { description: "DID does not exist" },
          "410": { description: "DID is deactivated" },
        },
      },
    },
    "/1.0/submit": {
      post: {
        summary: "Submit a signed transaction to the network",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["signedXdr", "network"],
                properties: {
                  signedXdr: { type: "string", description: "Signed transaction envelope, base64 XDR" },
                  network: { type: "string", enum: ["public", "testnet", "futurenet"] },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "{ status, hash, latestLedger }" },
          "400": { description: "Malformed transaction XDR" },
          "500": { description: "Submission or network failure" },
        },
      },
    },
  },
};
