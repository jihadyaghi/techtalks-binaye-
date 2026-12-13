// Unit tests for the Monthly Dues allocation (BIN-17).
// Run: npm run test:dues   (Node 22.6+ runs TypeScript test files directly)
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  AllocationError,
  allocateByLargestRemainder,
  formatMoney,
  formatShareUnits,
  parseShareUnits,
  type ShareInput,
} from "../src/lib/dues/allocation.ts";

const share = (apartmentNumber: string, percentage: string, apartmentId = apartmentNumber): ShareInput => {
  const units = parseShareUnits(percentage);
  if (units === null) throw new Error(`bad test percentage ${percentage}`);
  return { apartmentId, apartmentNumber, shareUnits: units };
};

const amounts = (rows: { amountCents: bigint }[]) => rows.map((row) => row.amountCents.toString());
const total = (rows: { amountCents: bigint }[]) => rows.reduce((sum, row) => sum + row.amountCents, BigInt(0));

describe("parseShareUnits / formatShareUnits", () => {
  it("parses DECIMAL(7,4) text exactly", () => {
    assert.equal(parseShareUnits("25"), BigInt(250000));
    assert.equal(parseShareUnits("33.3333"), BigInt(333333));
    assert.equal(parseShareUnits("0.0001"), BigInt(1));
    assert.equal(parseShareUnits("100.0000"), BigInt(1000000));
    assert.equal(formatShareUnits(BigInt(333334)), "33.3334");
  });
  it("rejects invalid or out-of-range text", () => {
    for (const bad of ["", "-1", "1.23456", "100.0001", "abc", "1e2"]) assert.equal(parseShareUnits(bad), null, bad);
  });
});

describe("allocateByLargestRemainder", () => {
  it("splits evenly when it divides exactly (task example: $200 at 30/25/25/20)", () => {
    const rows = allocateByLargestRemainder(BigInt(20000), [share("1A", "30"), share("1B", "25"), share("2A", "25"), share("2B", "20")]);
    assert.deepEqual(amounts(rows), ["6000", "5000", "5000", "4000"]);
  });

  it("gives leftover cents to the largest remainders and reconciles exactly ($100 / 3)", () => {
    const rows = allocateByLargestRemainder(BigInt(10000), [share("1", "33.3333"), share("2", "33.3333"), share("3", "33.3334")]);
    // exact: 3333.33, 3333.33, 3333.34 -> floors 3333/3333/3333, 1 cent left -> apartment 3 (largest remainder)
    assert.deepEqual(amounts(rows), ["3333", "3333", "3334"]);
    assert.equal(total(rows), BigInt(10000));
  });

  it("breaks exact ties deterministically by share size, then apartment number", () => {
    const rows = allocateByLargestRemainder(BigInt(2), [share("10", "33.3333"), share("2", "33.3334"), share("9", "33.3333")]);
    // all floors are 0, 2 cents left. Remainders: 666666, 666668, 666666 -> apt "2" first, then "9" before "10".
    assert.deepEqual(amounts(rows), ["0", "1", "1"]);
  });

  it("is independent of input order", () => {
    const a = [share("1", "12.5"), share("2", "37.5"), share("3", "50")];
    const b = [a[2], a[0], a[1]];
    const byApt = (rows: { apartmentId: string; amountCents: bigint }[]) =>
      Object.fromEntries(rows.map((row) => [row.apartmentId, row.amountCents.toString()]));
    assert.deepEqual(byApt(allocateByLargestRemainder(BigInt(12345), a)), byApt(allocateByLargestRemainder(BigInt(12345), b)));
  });

  it("handles negative totals (net credit from adjustments) symmetrically", () => {
    const shares = [share("1", "33.3333"), share("2", "33.3333"), share("3", "33.3334")];
    const rows = allocateByLargestRemainder(BigInt(-10000), shares);
    assert.deepEqual(amounts(rows), ["-3333", "-3333", "-3334"]);
    assert.equal(total(rows), BigInt(-10000));
  });

  it("handles zero", () => {
    assert.deepEqual(amounts(allocateByLargestRemainder(BigInt(0), [share("1", "60"), share("2", "40")])), ["0", "0"]);
  });

  it("handles very large amounts without losing precision", () => {
    const huge = BigInt("9000000000000000001"); // above Number.MAX_SAFE_INTEGER
    const rows = allocateByLargestRemainder(huge, [share("1", "33.3333"), share("2", "33.3333"), share("3", "33.3334")]);
    assert.equal(total(rows), huge);
  });

  it("always reconciles: 2,000 random cases", () => {
    let seed = 42;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed;
    };
    for (let run = 0; run < 2000; run += 1) {
      const count = 1 + (random() % 25);
      const units: bigint[] = [];
      let left = 1000000;
      for (let i = 0; i < count - 1; i += 1) {
        const part = left === 0 ? 0 : random() % (left + 1);
        units.push(BigInt(part));
        left -= part;
      }
      units.push(BigInt(left));
      const shares = units.map((u, i) => ({ apartmentId: String(i + 1), apartmentNumber: String(i + 1), shareUnits: u }));
      const totalCents = BigInt(random() % 10000000) - BigInt(5000000);
      const rows = allocateByLargestRemainder(totalCents, shares);
      assert.equal(total(rows), totalCents);
      // each apartment is within 1 cent of its exact share
      for (const row of rows) {
        const exactTimesScale = (totalCents < BigInt(0) ? -totalCents : totalCents) * row.shareUnits;
        const amount = row.amountCents < BigInt(0) ? -row.amountCents : row.amountCents;
        const diff = amount * BigInt(1000000) - exactTimesScale;
        assert.ok(diff > BigInt(-1000000) && diff < BigInt(1000000), "within one cent");
      }
    }
  });

  it("refuses shares that don't total exactly 100%", () => {
    assert.throws(
      () => allocateByLargestRemainder(BigInt(100), [share("1", "50"), share("2", "49.9999")]),
      (error: unknown) => error instanceof AllocationError && error.code === "SHARES_NOT_100",
    );
  });

  it("refuses duplicate apartments and empty share versions", () => {
    assert.throws(() => allocateByLargestRemainder(BigInt(100), [share("1", "50", "7"), share("1", "50", "7")]), /appears twice/);
    assert.throws(() => allocateByLargestRemainder(BigInt(100), []), /no apartments/);
  });
});

describe("formatMoney", () => {
  it("formats signed cents", () => {
    assert.equal(formatMoney("123456", "USD"), "$1,234.56");
    assert.equal(formatMoney("-5", "USD"), "−$0.05");
    assert.equal(formatMoney(BigInt(100000000), "USD"), "$1,000,000.00");
  });
});
