import { HttpError } from "@/lib/http";

import {
  MEMBERSHIP_ROLES,
  MEMBERSHIP_STATUSES,
  type MembershipRole,
  type MembershipStatus,
  type AddMemberInput,
  type UpdateMemberRolesInput,
  type UpdateMemberStatusInput,
} from "./types";

function invalid(
  message: string,
  fieldErrors?: Record<string, string>
): never {
  throw new HttpError(
    400,
    message,
    "VALIDATION_ERROR",
    undefined,
    fieldErrors
  );
}

function requireObject(
  input: unknown
): Record<string, unknown> {
  if (
    typeof input !== "object" ||
    input === null ||
    Array.isArray(input)
  ) {
    invalid("The request body must be an object.");
  }

  return input as Record<string, unknown>;
}

function rejectUnknownFields(
  input: Record<string, unknown>,
  allowedFields: readonly string[]
): void {
  for (const field of Object.keys(input)) {
    if (!allowedFields.includes(field)) {
      invalid("The request contains an unsupported field.", {
        [field]: "This field is not allowed.",
      });
    }
  }
}

export function parseMemberEmail(
  value: unknown
): string {
  if (typeof value !== "string") {
    invalid("A valid email address is required.", {
      email: "Enter the member's email address.",
    });
  }

  const email = value.trim().toLowerCase();

  if (
    email.length === 0 ||
    email.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    invalid("A valid email address is required.", {
      email: "Enter a valid email address.",
    });
  }

  return email;
}

export function parseMembershipRoles(
  value: unknown
): MembershipRole[] {
  if (!Array.isArray(value) || value.length === 0) {
    invalid("At least one role is required.", {
      roles: "Select at least one building role.",
    });
  }

  if (value.length > MEMBERSHIP_ROLES.length) {
    invalid("Too many roles were provided.", {
      roles: "Select only supported building roles.",
    });
  }

  const roles = new Set<MembershipRole>();

  for (const role of value) {
    if (
      typeof role !== "string" ||
      !MEMBERSHIP_ROLES.includes(
        role as MembershipRole
      )
    ) {
      invalid("An unsupported building role was provided.", {
        roles: "Select valid building roles.",
      });
    }

    const validRole = role as MembershipRole;

    if (roles.has(validRole)) {
      invalid("Duplicate roles are not allowed.", {
        roles: "Each role may only be selected once.",
      });
    }

    roles.add(validRole);
  }

  return MEMBERSHIP_ROLES.filter((role) =>
    roles.has(role)
  );
}

export function parseMembershipStatus(
  value: unknown
): MembershipStatus {
  if (
    typeof value !== "string" ||
    !MEMBERSHIP_STATUSES.includes(
      value as MembershipStatus
    )
  ) {
    invalid("Invalid membership status.", {
      status: "Status must be ACTIVE or INACTIVE.",
    });
  }

  return value as MembershipStatus;
}

export function parseAddMemberInput(
  input: unknown
): AddMemberInput {
  const body = requireObject(input);

  rejectUnknownFields(body, ["email", "roles"]);

  return {
    email: parseMemberEmail(body.email),
    roles: parseMembershipRoles(body.roles),
  };
}

export function parseUpdateMemberRolesInput(
  input: unknown
): UpdateMemberRolesInput {
  const body = requireObject(input);

  rejectUnknownFields(body, ["roles"]);

  return {
    roles: parseMembershipRoles(body.roles),
  };
}

export function parseUpdateMemberStatusInput(
  input: unknown
): UpdateMemberStatusInput {
  const body = requireObject(input);

  rejectUnknownFields(body, ["status"]);

  return {
    status: parseMembershipStatus(body.status),
  };
}