import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  validateShareItems,
} from "@/lib/shares/validation";

import type {
  ShareValidationOptions,
} from "@/lib/shares/validation";

import type {
  ApartmentForShares,
} from "@/lib/shares/types";

const BUILDING_ID = "1";

const APPROVAL_OPTIONS: ShareValidationOptions = {
  decimalPlaces: 4,
  allowZeroShares: false,
  requireAllEligibleApartments: true,
  requireTotalToEqual100: true,
};

const DRAFT_OPTIONS: ShareValidationOptions = {
  ...APPROVAL_OPTIONS,
  requireAllEligibleApartments: false,
  requireTotalToEqual100: false,
};

function apartment(
  id: string,
  buildingId = BUILDING_ID,
  eligible = true
): ApartmentForShares {
  return {
    id,
    buildingId,
    apartmentNumber: id,
    eligible,
  };
}

function share(
  apartmentId: string,
  percentage: string
) {
  return {
    apartmentId,
    percentage,
  };
}

const APARTMENTS = [
  apartment("1"),
  apartment("2"),
  apartment("3"),
];

describe("Share approval validation", () => {
  it("accepts shares totaling exactly 100 percent", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [
        share("1", "40"),
        share("2", "35"),
        share("3", "25"),
      ],
      APPROVAL_OPTIONS
    );

    assert.equal(result.valid, true);
    assert.equal(Number(result.total), 100);
    assert.equal(result.issues.length, 0);
  });

  it("accepts exact four-decimal percentages", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [
        share("1", "33.3333"),
        share("2", "33.3333"),
        share("3", "33.3334"),
      ],
      APPROVAL_OPTIONS
    );

    assert.equal(result.valid, true);
    assert.equal(Number(result.total), 100);
  });

  it("accepts a single apartment with 100 percent", () => {
    const result = validateShareItems(
      BUILDING_ID,
      [apartment("1")],
      [share("1", "100")],
      APPROVAL_OPTIONS
    );

    assert.equal(result.valid, true);
  });

  it("rejects totals below 100 percent", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [
        share("1", "30"),
        share("2", "30"),
        share("3", "30"),
      ],
      APPROVAL_OPTIONS
    );

    assert.equal(result.valid, false);

    assert.ok(
      result.issues.some(
        issue => issue.code === "TOTAL_NOT_100"
      )
    );
  });

  it("rejects totals above 100 percent", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [
        share("1", "40"),
        share("2", "40"),
        share("3", "40"),
      ],
      APPROVAL_OPTIONS
    );

    assert.equal(result.valid, false);

    assert.ok(
      result.issues.some(
        issue => issue.code === "TOTAL_NOT_100"
      )
    );
  });

  it("rejects a total of 99.9999 percent", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [
        share("1", "33.3333"),
        share("2", "33.3333"),
        share("3", "33.3333"),
      ],
      APPROVAL_OPTIONS
    );

    assert.equal(result.valid, false);

    assert.ok(
      result.issues.some(
        issue => issue.code === "TOTAL_NOT_100"
      )
    );
  });

  it("rejects missing eligible apartments", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [
        share("1", "50"),
        share("2", "50"),
      ],
      APPROVAL_OPTIONS
    );

    assert.equal(result.valid, false);

    assert.ok(
      result.issues.some(
        issue =>
          issue.code === "MISSING_APARTMENT" &&
          issue.apartmentId === "3"
      )
    );
  });

  it("rejects an empty approval", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [],
      APPROVAL_OPTIONS
    );

    assert.equal(result.valid, false);
  });
});

describe("Share apartment integrity", () => {
  it("rejects duplicate apartment shares", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [
        share("1", "50"),
        share("1", "50"),
      ],
      DRAFT_OPTIONS
    );

    assert.equal(result.valid, false);

    assert.ok(
      result.issues.some(
        issue => issue.code === "DUPLICATE_APARTMENT"
      )
    );
  });

  it("rejects unknown apartments", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [share("999", "100")],
      DRAFT_OPTIONS
    );

    assert.equal(result.valid, false);

    assert.ok(
      result.issues.some(
        issue => issue.code === "UNKNOWN_APARTMENT"
      )
    );
  });

  it("rejects apartments belonging to another building", () => {
    const result = validateShareItems(
      BUILDING_ID,
      [apartment("4", "2")],
      [share("4", "100")],
      DRAFT_OPTIONS
    );

    assert.equal(result.valid, false);

    assert.ok(
      result.issues.some(
        issue => issue.code === "OTHER_BUILDING"
      )
    );
  });

  it("rejects inactive apartments", () => {
    const result = validateShareItems(
      BUILDING_ID,
      [apartment("4", BUILDING_ID, false)],
      [share("4", "100")],
      DRAFT_OPTIONS
    );

    assert.equal(result.valid, false);

    assert.ok(
      result.issues.some(
        issue => issue.code === "INELIGIBLE_APARTMENT"
      )
    );
  });

  it("does not require shares for inactive apartments", () => {
    const result = validateShareItems(
      BUILDING_ID,
      [
        apartment("1"),
        apartment("2", BUILDING_ID, false),
      ],
      [share("1", "100")],
      APPROVAL_OPTIONS
    );

    assert.equal(result.valid, true);
  });

  it("does not require apartments from another building", () => {
    const result = validateShareItems(
      BUILDING_ID,
      [
        apartment("1"),
        apartment("2", "2"),
      ],
      [share("1", "100")],
      APPROVAL_OPTIONS
    );

    assert.equal(result.valid, true);
  });
});

describe("Share percentage validation", () => {
  for (const percentage of [
    "-10",
    "abc",
    "33.33333",
    "1e2",
    "NaN",
    "Infinity",
    "",
  ]) {
    it(`rejects invalid percentage "${percentage}"`, () => {
      const result = validateShareItems(
        BUILDING_ID,
        APARTMENTS,
        [share("1", percentage)],
        DRAFT_OPTIONS
      );

      assert.equal(result.valid, false);

      assert.ok(
        result.issues.some(
          issue => issue.code === "INVALID_PERCENTAGE"
        )
      );
    });
  }

  it("rejects percentages above 100", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [share("1", "100.0001")],
      DRAFT_OPTIONS
    );

    assert.equal(result.valid, false);

    assert.ok(
      result.issues.some(
        issue =>
          issue.code === "PERCENTAGE_TOO_HIGH" ||
          issue.code === "INVALID_PERCENTAGE"
      )
    );
  });

  it("rejects zero shares when disabled", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [share("1", "0")],
      DRAFT_OPTIONS
    );

    assert.equal(result.valid, false);

    assert.ok(
      result.issues.some(
        issue => issue.code === "ZERO_SHARE"
      )
    );
  });

  it("accepts the smallest positive four-decimal share", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [share("1", "0.0001")],
      DRAFT_OPTIONS
    );

    assert.equal(result.valid, true);
  });
});

describe("Share draft validation", () => {
  it("allows incomplete draft totals", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [share("1", "40")],
      DRAFT_OPTIONS
    );

    assert.equal(result.valid, true);
    assert.equal(Number(result.total), 40);
  });

  it("allows empty drafts", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [],
      DRAFT_OPTIONS
    );

    assert.equal(result.valid, true);
    assert.equal(Number(result.total), 0);
  });

  it("rejects invalid percentages even in drafts", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [share("1", "-5")],
      DRAFT_OPTIONS
    );

    assert.equal(result.valid, false);
  });

  it("rejects duplicate apartments even in drafts", () => {
    const result = validateShareItems(
      BUILDING_ID,
      APARTMENTS,
      [
        share("1", "20"),
        share("1", "30"),
      ],
      DRAFT_OPTIONS
    );

    assert.equal(result.valid, false);
  });

  it("does not mutate the original input", () => {
    const apartments = structuredClone(APARTMENTS);

    const items = [
      share("1", "40"),
      share("2", "35"),
      share("3", "25"),
    ];

    const originalApartments =
      structuredClone(apartments);

    const originalItems =
      structuredClone(items);

    validateShareItems(
      BUILDING_ID,
      apartments,
      items,
      APPROVAL_OPTIONS
    );

    assert.deepEqual(
      apartments,
      originalApartments
    );

    assert.deepEqual(
      items,
      originalItems
    );
  });
});