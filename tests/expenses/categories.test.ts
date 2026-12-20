import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { DEFAULT_EXPENSE_CATEGORIES } from "@/lib/buildings/categories";

describe("default expense categories", () => {
  it("are the same in building approval and in migration 011", () => {
    const sql = readFileSync(path.resolve(import.meta.dirname, "../../database/migrations/011_default_expense_categories.sql"), "utf8");
    const names = [...sql.matchAll(/SELECT '([^']+)'/g)].map((match) => match[1]);
    assert.deepEqual(names, [...DEFAULT_EXPENSE_CATEGORIES]);
  });
  it("contain no duplicates", () => {
    assert.equal(new Set(DEFAULT_EXPENSE_CATEGORIES.map((name) => name.toLowerCase())).size, DEFAULT_EXPENSE_CATEGORIES.length);
  });
});
