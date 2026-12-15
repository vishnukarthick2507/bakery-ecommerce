import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const connection = {
    readyState: 0,
    close: vi.fn(async () => {
      connection.readyState = 0;
    }),
  };
  return {
    connection,
    connect: vi.fn(async () => {
      connection.readyState = 1;
    }),
    countDocuments: vi.fn(),
    adminCreate: vi.fn(),
    deleteMany: vi.fn(),
    insertMany: vi.fn(),
    hash: vi.fn(async () => "hashed-password"),
  };
});

vi.mock("dotenv", () => ({ default: { config: vi.fn() } }));
vi.mock("mongoose", () => {
  const mongooseMock = {
    connect: mocks.connect,
    connection: mocks.connection,
  };
  return { default: mongooseMock, ...mongooseMock };
});
vi.mock("bcryptjs", () => {
  const bcryptMock = { hash: mocks.hash };
  return { default: bcryptMock, ...bcryptMock };
});
vi.mock("../src/models/Admin.js", () => ({
  Admin: { countDocuments: mocks.countDocuments, create: mocks.adminCreate },
}));
vi.mock("../src/models/Product.js", () => ({
  Product: { deleteMany: mocks.deleteMany, insertMany: mocks.insertMany },
}));

import {
  extractMongoDatabaseName,
  validateUatRazorpayKey,
} from "../src/config/uatStartupGuard.js";
import * as seedAdminModule from "../src/seedAdmin.js";
import * as seedProductsModule from "../src/seedProducts.js";

const ATLAS_URI =
  "mongodb+srv://uatuser:SUPERSECRETPW@cluster0.example.mongodb.net/bakery_uat?retryWrites=true&w=majority";
const LOCAL_URI = "mongodb://127.0.0.1:27018/bluebell_whatsapp_uat";
const ADMIN_PASSWORD = "StrongPass1!";

let logSpy: ReturnType<typeof vi.spyOn>;
let errorSpy: ReturnType<typeof vi.spyOn>;

function clearSeedEnv() {
  delete process.env.MONGODB_URI;
  delete process.env.SEED_ADMIN_CONFIRM;
  delete process.env.ADMIN_SEED_USERNAME;
  delete process.env.ADMIN_SEED_PASSWORD;
  delete process.env.SEED_PRODUCTS_CONFIRM;
  delete process.env.RAZORPAY_KEY_ID;
  process.exitCode = undefined;
}

beforeEach(() => {
  vi.clearAllMocks();
  clearSeedEnv();
  mocks.connection.readyState = 0;
  mocks.countDocuments.mockResolvedValue(0);
  mocks.adminCreate.mockResolvedValue({});
  mocks.deleteMany.mockResolvedValue({});
  mocks.insertMany.mockResolvedValue(seedProductStub());
  logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  clearSeedEnv();
  vi.restoreAllMocks();
});

function seedProductStub() {
  return [{}, {}, {}, {}, {}];
}

function setAdminEnv(overrides: Record<string, string | undefined> = {}) {
  const env: Record<string, string | undefined> = {
    MONGODB_URI: ATLAS_URI,
    SEED_ADMIN_CONFIRM: seedAdminModule.REQUIRED_ATLAS_CONFIRMATION,
    ADMIN_SEED_USERNAME: "uatadmin",
    ADMIN_SEED_PASSWORD: ADMIN_PASSWORD,
    ...overrides,
  };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function setProductsEnv(overrides: Record<string, string | undefined> = {}) {
  const env: Record<string, string | undefined> = {
    MONGODB_URI: ATLAS_URI,
    SEED_PRODUCTS_CONFIRM: seedProductsModule.REQUIRED_SEED_PRODUCTS_CONFIRMATION,
    ...overrides,
  };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

describe("UAT startup Razorpay guard", () => {
  it("extracts the database name from mongodb:// and mongodb+srv:// URIs", () => {
    expect(extractMongoDatabaseName(ATLAS_URI)).toBe("bakery_uat");
    expect(extractMongoDatabaseName("mongodb://user:pass@host:27017/bakery_uat?x=1")).toBe("bakery_uat");
    expect(extractMongoDatabaseName(LOCAL_URI)).toBe("bluebell_whatsapp_uat");
  });

  it("returns null when the database name is missing, malformed or followed by an extra path", () => {
    expect(extractMongoDatabaseName(undefined)).toBeNull();
    expect(extractMongoDatabaseName("")).toBeNull();
    expect(extractMongoDatabaseName("mongodb+srv://cluster.example/")).toBeNull();
    expect(extractMongoDatabaseName("mongodb+srv://cluster.example/bakery_uat/extra")).toBeNull();
    expect(extractMongoDatabaseName("mongodb+srv://[bad/bakery_uat")).toBeNull();
    expect(extractMongoDatabaseName("http://host/bakery_uat")).toBeNull();
  });

  it("accepts a test key (rzp_test_) when the database is bakery_uat", () => {
    expect(
      validateUatRazorpayKey({ MONGODB_URI: ATLAS_URI, RAZORPAY_KEY_ID: "rzp_test_ABC123" }),
    ).toEqual({ ok: true });
  });

  it("refuses a live key when the database is bakery_uat and does not print the key", () => {
    const result = validateUatRazorpayKey({
      MONGODB_URI: ATLAS_URI,
      RAZORPAY_KEY_ID: "rzp_live_SECRETKEY123",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toMatch(/rzp_test_/);
      expect(result.message).not.toContain("rzp_live_SECRETKEY123");
      expect(result.message).not.toContain("SUPERSECRETPW");
    }
  });

  it("refuses a missing or empty key when the database is bakery_uat", () => {
    const missing = validateUatRazorpayKey({ MONGODB_URI: ATLAS_URI });
    const blank = validateUatRazorpayKey({ MONGODB_URI: ATLAS_URI, RAZORPAY_KEY_ID: "   " });
    expect(missing.ok).toBe(false);
    expect(blank.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.message).toMatch(/RAZORPAY_KEY_ID is missing/);
      expect(missing.message).not.toContain("SUPERSECRETPW");
    }
  });

  it("does nothing for every other database name (live or missing key)", () => {
    const otherUris = [
      "mongodb+srv://u:p@cluster.example/test",
      "mongodb+srv://u:p@cluster.example/bakery_staging",
      "mongodb+srv://u:p@cluster.example/bakery_uat_x",
      "mongodb+srv://u:p@cluster.example/",
      "mongodb+srv://u:p@cluster.example/bakery_uat/extra",
      LOCAL_URI,
      undefined,
      "",
    ];
    for (const uri of otherUris) {
      expect(validateUatRazorpayKey({ MONGODB_URI: uri, RAZORPAY_KEY_ID: "rzp_live_X" })).toEqual({ ok: true });
      expect(validateUatRazorpayKey({ MONGODB_URI: uri })).toEqual({ ok: true });
    }
  });
});

describe("seedAdmin target validation", () => {
  it("accepts the existing local UAT target", () => {
    expect(seedAdminModule.validateMongoTarget(LOCAL_URI)).toEqual({ ok: true, target: "local" });
    expect(
      seedAdminModule.validateMongoTarget("mongodb://127.0.0.1:27018/bluebell_whatsapp_uat?authSource=admin"),
    ).toEqual({ ok: true, target: "local" });
  });

  it("accepts an Atlas mongodb+srv target whose database name is exactly bakery_uat", () => {
    expect(seedAdminModule.validateMongoTarget(ATLAS_URI)).toEqual({
      ok: true,
      target: "atlas_bakery_uat",
    });
  });

  it("refuses every other Atlas database name", () => {
    for (const name of ["test", "bakery_staging", "bluebell_whatsapp_uat", "bakery_uat_x", "bakery_uat2"]) {
      const result = seedAdminModule.validateMongoTarget(
        `mongodb+srv://u:p@cluster.example/${name}?retryWrites=true`,
      );
      expect(result.ok).toBe(false);
    }
    expect(seedAdminModule.validateMongoTarget("mongodb+srv://u:p@cluster.example").ok).toBe(false);
    expect(seedAdminModule.validateMongoTarget("mongodb+srv://u:p@cluster.example/").ok).toBe(false);
    expect(seedAdminModule.validateMongoTarget("mongodb+srv://u:p@cluster.example/bakery_uat/extra").ok).toBe(false);
    expect(seedAdminModule.validateMongoTarget("mongodb+srv://u:p@h1,h2/bakery_uat").ok).toBe(false);
  });

  it("refuses other local/remote/malformed/missing targets", () => {
    const bad = [
      undefined,
      "",
      "mongodb://127.0.0.1:27017/bluebell_whatsapp_uat",
      "mongodb://localhost:27017/bluebell_whatsapp_uat",
      "mongodb://localhost:27018/bluebell_whatsapp_uat",
      "mongodb://127.0.0.1:27018/bakery_uat",
      "mongodb://127.0.0.1:27018/test",
      "mongodb://remote.example.com:27018/bluebell_whatsapp_uat",
      "mongodb://127.0.0.1:27018/bluebell_whatsapp_uat/extra",
      "mongodb://127.0.0.1:27018/",
      "mongodb+srv://[bad/bakery_uat",
      "postgres://127.0.0.1:27018/bluebell_whatsapp_uat",
    ];
    for (const uri of bad) {
      expect(seedAdminModule.validateMongoTarget(uri).ok).toBe(false);
    }
  });
});

describe("seedAdmin confirmation", () => {
  it("accepts the local confirm only for the local target", () => {
    const env = { SEED_ADMIN_CONFIRM: seedAdminModule.REQUIRED_SEED_CONFIRMATION };
    expect(seedAdminModule.hasExplicitExecutionConfirmation(env, [], "local")).toBe(true);
    expect(seedAdminModule.hasExplicitExecutionConfirmation(env, [], "atlas_bakery_uat")).toBe(false);
    expect(
      seedAdminModule.hasExplicitExecutionConfirmation(
        {},
        ["--confirm-seed-admin-local-uat"],
        "local",
      ),
    ).toBe(true);
  });

  it("requires the new Atlas confirm value for the Atlas target", () => {
    expect(seedAdminModule.REQUIRED_ATLAS_CONFIRMATION).toBe(
      "I_UNDERSTAND_CREATE_UAT_ADMIN_BAKERY_UAT",
    );
    const env = { SEED_ADMIN_CONFIRM: seedAdminModule.REQUIRED_ATLAS_CONFIRMATION };
    expect(seedAdminModule.hasExplicitExecutionConfirmation(env, [], "atlas_bakery_uat")).toBe(true);
    expect(seedAdminModule.hasExplicitExecutionConfirmation(env, [], "local")).toBe(false);
    expect(
      seedAdminModule.hasExplicitExecutionConfirmation(
        {},
        [`--confirm=${seedAdminModule.REQUIRED_ATLAS_CONFIRMATION}`],
        "atlas_bakery_uat",
      ),
    ).toBe(true);
  });

  it("refuses wrong or missing confirm values", () => {
    expect(seedAdminModule.hasExplicitExecutionConfirmation({}, [], "local")).toBe(false);
    expect(seedAdminModule.hasExplicitExecutionConfirmation({}, [], "atlas_bakery_uat")).toBe(false);
    expect(
      seedAdminModule.hasExplicitExecutionConfirmation({ SEED_ADMIN_CONFIRM: "WRONG" }, [], "local"),
    ).toBe(false);
    expect(
      seedAdminModule.hasExplicitExecutionConfirmation(
        { SEED_ADMIN_CONFIRM: "WRONG" },
        [],
        "atlas_bakery_uat",
      ),
    ).toBe(false);
  });
});

describe("seedAdmin run behavior", () => {
  it("refuses when an admin already exists", async () => {
    setAdminEnv();
    mocks.countDocuments.mockResolvedValue(1);

    await seedAdminModule.seedAdmin();

    expect(process.exitCode).toBe(1);
    expect(mocks.countDocuments).toHaveBeenCalledTimes(1);
    expect(mocks.adminCreate).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("already exist"));
  });

  it("creates an admin on Atlas bakery_uat with the Atlas confirm and never prints secrets", async () => {
    setAdminEnv();

    await seedAdminModule.seedAdmin();

    expect(process.exitCode).toBeUndefined();
    expect(mocks.connect).toHaveBeenCalledWith(ATLAS_URI, { serverSelectionTimeoutMS: 10000 });
    expect(mocks.hash).toHaveBeenCalledWith(ADMIN_PASSWORD, 10);
    expect(mocks.adminCreate).toHaveBeenCalledWith({
      username: "uatadmin",
      password: "hashed-password",
      role: "ADMIN",
    });
    const allOutput = [
      ...logSpy.mock.calls.flat(),
      ...errorSpy.mock.calls.flat(),
    ].map(String).join("\n");
    expect(allOutput).toContain("bakery_uat");
    expect(allOutput).not.toContain("SUPERSECRETPW");
    expect(allOutput).not.toContain(ATLAS_URI);
    expect(allOutput).not.toContain(ADMIN_PASSWORD);
  });

  it("refuses a wrong database (bakery_staging) before connecting", async () => {
    setAdminEnv({ MONGODB_URI: "mongodb+srv://u:p@cluster.example/bakery_staging" });

    await seedAdminModule.seedAdmin();

    expect(process.exitCode).toBe(1);
    expect(mocks.connect).not.toHaveBeenCalled();
    expect(mocks.adminCreate).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("bakery_uat"));
  });

  it("refuses the Atlas target when only the local confirm value is given", async () => {
    setAdminEnv({ SEED_ADMIN_CONFIRM: seedAdminModule.REQUIRED_SEED_CONFIRMATION });

    await seedAdminModule.seedAdmin();

    expect(process.exitCode).toBe(1);
    expect(mocks.connect).not.toHaveBeenCalled();
    expect(mocks.adminCreate).not.toHaveBeenCalled();
  });

  it("refuses the local target when only the Atlas confirm value is given", async () => {
    setAdminEnv({
      MONGODB_URI: LOCAL_URI,
      SEED_ADMIN_CONFIRM: seedAdminModule.REQUIRED_ATLAS_CONFIRMATION,
    });

    await seedAdminModule.seedAdmin();

    expect(process.exitCode).toBe(1);
    expect(mocks.connect).not.toHaveBeenCalled();
  });

  it("refuses when the confirm value is missing", async () => {
    setAdminEnv({ SEED_ADMIN_CONFIRM: undefined });

    await seedAdminModule.seedAdmin();

    expect(process.exitCode).toBe(1);
    expect(mocks.connect).not.toHaveBeenCalled();
  });
});

describe("seedProducts target and confirm", () => {
  it("accepts an Atlas mongodb+srv target whose database name is exactly bakery_uat", () => {
    expect(seedProductsModule.validateMongoTarget(ATLAS_URI)).toEqual({ ok: true });
  });

  it("refuses every other database name, non-SRV and malformed targets", () => {
    const bad = [
      undefined,
      "",
      "mongodb+srv://u:p@cluster.example/test",
      "mongodb+srv://u:p@cluster.example/bakery_staging",
      "mongodb+srv://u:p@cluster.example/bakery_uat_x",
      "mongodb+srv://u:p@cluster.example/bluebell_whatsapp_uat",
      "mongodb+srv://u:p@cluster.example",
      "mongodb+srv://u:p@cluster.example/",
      "mongodb+srv://u:p@cluster.example/bakery_uat/extra",
      "mongodb+srv://u:p@h1,h2/bakery_uat",
      "mongodb://127.0.0.1:27018/bakery_uat",
      "mongodb://127.0.0.1:27018/bluebell_whatsapp_uat",
      "mongodb+srv://[bad/bakery_uat",
      "postgres://host/bakery_uat",
    ];
    for (const uri of bad) {
      expect(seedProductsModule.validateMongoTarget(uri).ok).toBe(false);
    }
  });

  it("requires the exact SEED_PRODUCTS_CONFIRM value", () => {
    expect(seedProductsModule.REQUIRED_SEED_PRODUCTS_CONFIRMATION).toBe(
      "I_UNDERSTAND_SEED_UAT_BAKERY_UAT",
    );
    expect(
      seedProductsModule.hasExplicitExecutionConfirmation({
        SEED_PRODUCTS_CONFIRM: "I_UNDERSTAND_SEED_UAT_BAKERY_UAT",
      }),
    ).toBe(true);
    expect(seedProductsModule.hasExplicitExecutionConfirmation({})).toBe(false);
    expect(
      seedProductsModule.hasExplicitExecutionConfirmation({ SEED_PRODUCTS_CONFIRM: "WRONG" }),
    ).toBe(false);
    expect(
      seedProductsModule.hasExplicitExecutionConfirmation({
        SEED_PRODUCTS_CONFIRM: seedAdminModule.REQUIRED_ATLAS_CONFIRMATION,
      }),
    ).toBe(false);
  });

  it("refuses to run against test, bakery_staging or local before connecting", async () => {
    const badUris = [
      undefined,
      "",
      "mongodb+srv://u:p@cluster.example/test",
      "mongodb+srv://u:p@cluster.example/bakery_staging",
      "mongodb+srv://u:p@cluster.example/bakery_uat_x",
      LOCAL_URI,
    ];
    for (const uri of badUris) {
      setProductsEnv({ MONGODB_URI: uri });
      await seedProductsModule.seedProducts();
      expect(process.exitCode).toBe(1);
      process.exitCode = undefined;
    }
    expect(mocks.connect).not.toHaveBeenCalled();
    expect(mocks.deleteMany).not.toHaveBeenCalled();
    expect(mocks.insertMany).not.toHaveBeenCalled();
  });

  it("refuses when the confirm value is wrong or missing", async () => {
    setProductsEnv({ SEED_PRODUCTS_CONFIRM: "WRONG" });
    await seedProductsModule.seedProducts();
    expect(process.exitCode).toBe(1);
    process.exitCode = undefined;

    setProductsEnv({ SEED_PRODUCTS_CONFIRM: undefined });
    await seedProductsModule.seedProducts();
    expect(process.exitCode).toBe(1);

    expect(mocks.connect).not.toHaveBeenCalled();
  });

  it("seeds only when the target is Atlas bakery_uat and the confirm matches", async () => {
    setProductsEnv();

    await seedProductsModule.seedProducts();

    expect(process.exitCode).toBeUndefined();
    expect(mocks.connect).toHaveBeenCalledWith(ATLAS_URI);
    expect(mocks.deleteMany).toHaveBeenCalledTimes(1);
    expect(mocks.insertMany).toHaveBeenCalledTimes(1);
    expect(mocks.insertMany.mock.calls[0]?.[0]).toHaveLength(5);
    expect(logSpy).toHaveBeenCalledWith("Inserted 5 products into bakery_uat.");
    const allOutput = [
      ...logSpy.mock.calls.flat(),
      ...errorSpy.mock.calls.flat(),
    ].map(String).join("\n");
    expect(allOutput).not.toContain("SUPERSECRETPW");
    expect(allOutput).not.toContain(ATLAS_URI);
  });
});
