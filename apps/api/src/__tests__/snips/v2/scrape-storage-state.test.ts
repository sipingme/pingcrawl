import request from "supertest";
import {
  TEST_API_URL,
  scrapeTimeout,
  Identity,
  idmux,
  HAS_PLAYWRIGHT,
  testIf,
} from "../lib";
import { scrapeRaw, scrape } from "./lib";

const STORAGE_STATE_VALID = JSON.stringify({
  cookies: [
    {
      name: "test_cookie",
      value: "test_value",
      domain: "example.com",
      path: "/",
      expires: -1,
      httpOnly: false,
      secure: false,
      sameSite: "Lax",
    },
  ],
  origins: [
    {
      origin: "https://example.com",
      localStorage: [
        { name: "test_key", value: "test_value" },
      ],
    },
  ],
});

const STORAGE_STATE_INVALID = "{not valid json";

describe("V2 Scrape with storageState", () => {
  let identity: Identity;

  beforeAll(async () => {
    identity = await idmux({
      name: "v2-scrape-storage-state",
      concurrency: 100,
      credits: 1000000,
    });
  }, 10000);

  testIf(HAS_PLAYWRIGHT)(
    "should accept storageState in scrape request without error",
    async () => {
      const response = await scrapeRaw(
        {
          url: "https://example.com",
          formats: [{ type: "markdown" }],
          storageState: STORAGE_STATE_VALID,
          maxAge: 0,
        },
        identity,
      );

      expect(response.statusCode).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.markdown).toBeDefined();
    },
    scrapeTimeout,
  );

  testIf(HAS_PLAYWRIGHT)(
    "should scrape successfully without storageState (backward compat)",
    async () => {
      const data = await scrape(
        {
          url: "https://example.com",
          formats: [{ type: "markdown" }],
          maxAge: 0,
        },
        identity,
      );

      expect(data).toBeDefined();
      expect(data.markdown).toBeDefined();
      expect(data.markdown).toContain("Example Domain");
    },
    scrapeTimeout,
  );

  testIf(HAS_PLAYWRIGHT)(
    "should handle invalid storageState gracefully (scrape still works, state ignored)",
    async () => {
      const response = await scrapeRaw(
        {
          url: "https://example.com",
          formats: [{ type: "markdown" }],
          storageState: STORAGE_STATE_INVALID,
          maxAge: 0,
        },
        identity,
      );

      expect(response.statusCode).toBe(200);
      expect(response.body.success).toBe(true);
    },
    scrapeTimeout,
  );
});

describe("V2 Login endpoint", () => {
  let identity: Identity;

  beforeAll(async () => {
    identity = await idmux({
      name: "v2-login",
      concurrency: 100,
      credits: 1000000,
    });
  }, 10000);

  testIf(HAS_PLAYWRIGHT)(
    "should reject login request without url",
    async () => {
      const response = await request(TEST_API_URL)
        .post("/v2/login")
        .set("Authorization", `Bearer ${identity.apiKey}`)
        .set("Content-Type", "application/json")
        .send({});

      expect(response.statusCode).toBe(400);
    },
    scrapeTimeout,
  );

  testIf(HAS_PLAYWRIGHT)(
    "should reject login request with invalid url",
    async () => {
      const response = await request(TEST_API_URL)
        .post("/v2/login")
        .set("Authorization", `Bearer ${identity.apiKey}`)
        .set("Content-Type", "application/json")
        .send({ url: "not-a-url" });

      expect(response.statusCode).toBe(400);
    },
    scrapeTimeout,
  );
});

describe("V2 Site Search endpoint", () => {
  let identity: Identity;

  beforeAll(async () => {
    identity = await idmux({
      name: "v2-site-search",
      concurrency: 100,
      credits: 1000000,
    });
  }, 10000);

  testIf(HAS_PLAYWRIGHT)(
    "should reject site-search without site parameter",
    async () => {
      const response = await request(TEST_API_URL)
        .post("/v2/site-search")
        .set("Authorization", `Bearer ${identity.apiKey}`)
        .set("Content-Type", "application/json")
        .send({ args: { query: "test" } });

      expect(response.statusCode).toBe(400);
    },
    scrapeTimeout,
  );

  testIf(HAS_PLAYWRIGHT)(
    "should return 404 for non-existent site script",
    async () => {
      const response = await request(TEST_API_URL)
        .post("/v2/site-search")
        .set("Authorization", `Bearer ${identity.apiKey}`)
        .set("Content-Type", "application/json")
        .send({
          site: "nonexistent-site",
          action: "search",
          args: { query: "test" },
        });

      expect(response.statusCode).toBe(404);
    },
    scrapeTimeout,
  );
});
