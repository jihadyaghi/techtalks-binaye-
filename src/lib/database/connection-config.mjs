// Connection settings shared by the app (src/lib/db.ts) and by scripts/db-setup.mjs, so both always apply the
// same TLS rules. Plain JavaScript, because the setup script runs without a build step.
import { X509Certificate } from "node:crypto";
import { isIP } from "node:net";

/** Addresses on this computer: traffic never leaves it, so TLS is optional there. */
export function isLocalHost(host) {
  return host === "localhost" || host === "::1" || /^127(\.\d{1,3}){3}$/.test(host);
}

/**
 * The certificates in a PEM text. Some dashboards and .env files store line breaks as the two characters \n,
 * and the ca.pem that MySQL generates can end with a zero byte, so everything around the certificates is dropped.
 */
function readCertificate(value) {
  if (!value.trim()) return undefined;
  const pem = value.replace(/\\n/g, "\n").replace(/\r\n/g, "\n");
  const certificates = pem.match(/-----BEGIN CERTIFICATE-----[^-]+-----END CERTIFICATE-----/g) ?? [];
  try {
    if (certificates.length === 0) throw new Error("No certificate found.");
    for (const certificate of certificates) new X509Certificate(certificate);
  } catch {
    throw new Error("DB_SSL_CA isn't a valid certificate. Paste the whole PEM text, from BEGIN CERTIFICATE to END CERTIFICATE.");
  }
  return `${certificates.join("\n")}\n`;
}

/**
 * Reads DB_SSL and DB_SSL_CA. There is no setting for TLS without verification: it would hide an attacker
 * between the app and the database.
 *
 *   off              no TLS. The default on this computer; must be written out for any other host
 *   verify-ca        the server's certificate must be signed by DB_SSL_CA. For servers with their own
 *                    certificate authority, whose certificate carries no host name (Railway, default MySQL)
 *   verify-identity  as above, and the certificate must also belong to DB_HOST. DB_SSL_CA is optional
 *
 * @param {Record<string, string | undefined>} env
 * @param {string} host
 * @returns {{ mode: "verify-ca" | "verify-identity", ca: string | undefined } | null}
 */
export function readTls(env, host) {
  const mode = (env.DB_SSL ?? "").trim().toLowerCase();
  if (mode === "off") return null;
  if (mode === "") {
    if (isLocalHost(host)) return null;
    throw new Error(`DB_HOST (${host}) is not this computer, so DB_SSL must be set: verify-ca, verify-identity, or off for a trusted private network.`);
  }
  if (mode !== "verify-ca" && mode !== "verify-identity") {
    throw new Error("DB_SSL must be verify-ca, verify-identity or off.");
  }
  const ca = readCertificate(env.DB_SSL_CA ?? "");
  if (mode === "verify-ca" && !ca) {
    throw new Error("DB_SSL=verify-ca needs DB_SSL_CA. Without it, any certificate from a public authority would be accepted for any server.");
  }
  if (mode === "verify-identity" && isIP(host)) {
    throw new Error("DB_SSL=verify-identity needs a host name in DB_HOST: mysql2 can't compare a certificate with an IP address.");
  }
  return { mode, ca };
}

/** The `ssl` option of mysql2. If the server offers no TLS, mysql2 stops instead of continuing without it. */
export function toMysqlSsl(tls) {
  if (!tls) return undefined;
  return {
    minVersion: "TLSv1.2",
    rejectUnauthorized: true,
    verifyIdentity: tls.mode === "verify-identity",
    ...(tls.ca ? { ca: tls.ca } : {}),
  };
}

/**
 * Pool limits. On Vercel every instance has its own pool, so each stays small and gives connections back
 * quickly. mysql2 only closes idle connections when maxIdle is below connectionLimit.
 *
 * @param {Record<string, string | undefined>} env
 */
export function readPoolLimits(env) {
  const serverless = Boolean(env.VERCEL);
  const text = (env.DB_POOL_SIZE ?? "").trim();
  if (text && !/^([1-9]|[1-9]\d|100)$/.test(text)) throw new Error("DB_POOL_SIZE must be a whole number from 1 to 100.");
  const connectionLimit = text ? Number(text) : serverless ? 5 : 10;
  return serverless
    ? { connectionLimit, maxIdle: connectionLimit - 1, idleTimeout: 5_000 }
    : { connectionLimit, maxIdle: connectionLimit, idleTimeout: 60_000 };
}
