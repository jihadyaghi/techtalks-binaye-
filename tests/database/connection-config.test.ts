// DB_SSL, DB_SSL_CA and DB_POOL_SIZE rules, shared by the app and the setup script. No database needed.
import { strict as assert } from "node:assert";
import { rootCertificates } from "node:tls";
import { describe, it } from "node:test";
import { isLocalHost, readPoolLimits, readTls, toMysqlSsl } from "@/lib/database/connection-config.mjs";

const CA = rootCertificates[0];
const CLOUD = "example.proxy.rlwy.net";

describe("Database TLS settings", () => {
  it("DBC-01 needs no settings on this computer", () => {
    for (const host of ["localhost", "127.0.0.1", "127.0.1.1", "::1"]) {
      assert.equal(isLocalHost(host), true, host);
      assert.equal(readTls({}, host), null);
    }
    assert.equal(toMysqlSsl(null), undefined);
  });

  it("DBC-02 refuses a remote host without an explicit choice", () => {
    for (const host of [CLOUD, "10.0.0.5", "127.0.0.1.example.com", "localhost.example.com"]) {
      assert.throws(() => readTls({}, host), /DB_SSL must be set/, host);
      assert.throws(() => readTls({ DB_SSL: " " }, host), /DB_SSL must be set/, host);
    }
    assert.equal(readTls({ DB_SSL: "off" }, "mysql.internal"), null);
  });

  it("DBC-03 accepts no mode that skips verification", () => {
    for (const mode of ["true", "1", "require", "required", "preferred", "no-verify", "skip-verify"]) {
      assert.throws(() => readTls({ DB_SSL: mode, DB_SSL_CA: CA }, CLOUD), /must be verify-ca, verify-identity or off/, mode);
    }
  });

  it("DBC-04 verify-ca needs its certificate and checks the chain", () => {
    assert.throws(() => readTls({ DB_SSL: "verify-ca" }, CLOUD), /needs DB_SSL_CA/);
    const ssl = toMysqlSsl(readTls({ DB_SSL: "VERIFY-CA", DB_SSL_CA: CA }, CLOUD));
    assert.equal(ssl?.rejectUnauthorized, true);
    assert.equal(ssl?.verifyIdentity, false);
    assert.equal(ssl?.ca?.trim(), CA.trim());
  });

  it("DBC-05 verify-identity also checks the host name, with public authorities by default", () => {
    const ssl = toMysqlSsl(readTls({ DB_SSL: "verify-identity" }, CLOUD));
    assert.equal(ssl?.rejectUnauthorized, true);
    assert.equal(ssl?.verifyIdentity, true);
    assert.equal(ssl && "ca" in ssl, false);
    assert.throws(() => readTls({ DB_SSL: "verify-identity" }, "203.0.113.5"), /needs a host name/);
  });

  it("DBC-06 reads certificates with escaped or Windows line breaks, and refuses broken ones", () => {
    for (const value of [CA.replace(/\n/g, "\\n"), CA.replace(/\n/g, "\r\n"), `\n${CA}\n`, `${CA}\n\0`]) {
      assert.equal(readTls({ DB_SSL: "verify-ca", DB_SSL_CA: value }, CLOUD)?.ca?.trim(), CA.trim());
    }
    for (const value of ["./ca.pem", CA.slice(0, 200), CA.replace(/\n/g, " ").slice(0, 400)]) {
      assert.throws(() => readTls({ DB_SSL: "verify-ca", DB_SSL_CA: value }, CLOUD), /isn't a valid certificate/);
    }
  });
});

describe("Database pool limits", () => {
  it("DBC-07 keeps the local defaults, and small pools that close idle connections on Vercel", () => {
    assert.deepEqual(readPoolLimits({}), { connectionLimit: 10, maxIdle: 10, idleTimeout: 60_000 });
    assert.deepEqual(readPoolLimits({ VERCEL: "1" }), { connectionLimit: 5, maxIdle: 4, idleTimeout: 5_000 });
    assert.deepEqual(readPoolLimits({ VERCEL: "1", DB_POOL_SIZE: "1" }), { connectionLimit: 1, maxIdle: 0, idleTimeout: 5_000 });
    assert.equal(readPoolLimits({ DB_POOL_SIZE: "20" }).connectionLimit, 20);
  });

  it("DBC-08 refuses a pool size that isn't a whole number from 1 to 100", () => {
    for (const size of ["0", "-1", "2.5", "101", "many"]) assert.throws(() => readPoolLimits({ DB_POOL_SIZE: size }), /DB_POOL_SIZE/, size);
  });
});
