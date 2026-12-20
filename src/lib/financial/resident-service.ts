import "server-only";
import pool from "@/lib/db";
import { requireApiUser } from "@/lib/buildings/access";
import { requirePathId } from "@/lib/http";

import {listAuthorizedResidentApartments} from "@/lib/statements/permissions";
import {getCurrentStatementPosition} from "@/lib/statements/repository";
import {protectResidentFinancialPosition} from "@/lib/statements/privacy";
import { getFinancialBuilding } from "./repository";
import {
  forbidden,
  notFound,
  invalid,
} from "./errors";
import type {
  ResidentApartment,
  ResidentFinancialSummary,
} from "./types";

export async function getResidentApartments(buildingId: string): Promise<ResidentApartment[]> {
  requirePathId(buildingId, "Building");
  const user = await requireApiUser();
  const connection = await pool.getConnection();
  try {
    await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    const apartments =
      await listAuthorizedResidentApartments(connection,buildingId,user.id);
    const building = await getFinancialBuilding(connection,buildingId);
    if (!building) {
      throw notFound("Building");
    }
    await connection.commit();
    return apartments;
  } 
  catch (error) {
    await connection.rollback();
    throw error;
  } 
  finally {
    connection.release();
  }
}
export async function getResidentFinancialSummary(buildingId: string,apartmentId?: string): Promise<ResidentFinancialSummary> {
  requirePathId(buildingId, "Building");
  if (apartmentId !== undefined) {
    requirePathId(apartmentId, "Apartment");
  }
  const user = await requireApiUser();
  const connection = await pool.getConnection();

  try {
    await connection.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await connection.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    const authorizedApartments = await listAuthorizedResidentApartments(connection,buildingId,user.id);
    if (authorizedApartments.length === 0) {
      throw forbidden("You are not currently assigned to any apartment.");
    }
    if (apartmentId === undefined && authorizedApartments.length > 1) {
      throw invalid("Please select an apartment.", "APARTMENT_SELECTION_REQUIRED");
    }
    const selectedApartmentId = apartmentId ?? authorizedApartments[0].apartmentId;
    const apartment = authorizedApartments.find((item) => item.apartmentId === selectedApartmentId);
    if (!apartment) {
      throw forbidden("You do not have access to this apartment.");
    }
    const building = await getFinancialBuilding(connection,buildingId);
    if (!building) {
      throw notFound("Building");
    }
    const position = await getCurrentStatementPosition(connection,buildingId,selectedApartmentId);
    if (!position) {
      throw notFound("Apartment financial position");
    }
    const safePosition = protectResidentFinancialPosition(position);
    const result: ResidentFinancialSummary = {
      building,
      apartment,
      authorizedApartments,
      totalIssuedCents: safePosition.totalIssuedDuesCents,
      totalConfirmedPaidCents: safePosition.totalNetPaymentsCents,
      balanceCents: safePosition.balanceCents,
      outstandingCents: safePosition.outstandingCents,
      creditCents: safePosition.availableCreditCents,
      settlementStatus: safePosition.settlementStatus,
      statementHref: `/api/buildings/${buildingId}/apartments/${selectedApartmentId}/statement`,
    };
    await connection.commit();
    return result;
  } 
  catch (error) {
    await connection.rollback();
    throw error;
  } 
  finally {
    connection.release();
  }
}