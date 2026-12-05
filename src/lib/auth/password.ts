import "server-only";
import bcrypt from "bcryptjs";

const BCRYPT_COST = 12;

// Hash of a random string, used so that a login for an email that doesn't
// exist takes as long as one with a wrong password (no user enumeration by timing).
const DUMMY_HASH = "$2b$12$TgZMmvFpannOPGrScbWuWeiH1PEhP1ODHM.h6hAXtkVQ42hqsnQvK";

export function hashPassword(password: string) {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, hash: string | null | undefined) {
  if (!hash) {
    await bcrypt.compare(password, DUMMY_HASH);
    return false;
  }
  return bcrypt.compare(password, hash);
}
