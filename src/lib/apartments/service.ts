import "server-only";
import { withTransaction } from "@/lib/database/transaction";
import { createAuditLog } from "@/lib/audit";
import {requireApartmentBuildingAccess} from "./authorization";
import { ApartmentServiceError } from "./errors";
import {insertApartment,getBuildingApartments,getApartmentById,getApartmentForUpdate,updateApartmentRecord} from "./repository";
import type {Apartment,CreateApartmentInput,UpdateApartmentInput} from "./types";

function validateFloorNumber(floorNumber: number,numberOfFloors: number | null): void {
  if (!Number.isInteger(floorNumber) || floorNumber < -32768 || floorNumber > 32767) {
    throw new ApartmentServiceError("INVALID_FLOOR_NUMBER", "Invalid apartment floor number", 422);
  }
  if (numberOfFloors !== null && floorNumber > numberOfFloors) {
    throw new ApartmentServiceError("INVALID_FLOOR_NUMBER", "Apartment floor exceeds the building's number of floors",  422);
  }
}
export async function createApartment(userId: string,buildingId: string,input: CreateApartmentInput): Promise<Apartment> {
  return withTransaction(async (connection) => {
    const access = await requireApartmentBuildingAccess(connection,userId,buildingId);
    validateFloorNumber(input.floor_number,access.numberOfFloors);
    const apartmentId = await insertApartment(connection,buildingId,input);
    const apartment = await getApartmentById(connection,buildingId,apartmentId);
    if (!apartment) {
      throw new Error("Created apartment could not be retrieved");
    }
    await createAuditLog(connection, {
      actorUserId: userId,
      buildingId,
      action: "APARTMENT_CREATED",
      entityType: "APARTMENT",
      entityId: apartmentId,
      metadata: {
        apartment_number: apartment.apartment_number,
        floor_number: apartment.floor_number,
      },
    });
    return apartment;
  });
}
export async function listApartments(userId: string,buildingId: string): Promise<Apartment[]> {
  return withTransaction(async (connection) => {
    await requireApartmentBuildingAccess(connection,userId,buildingId);
    return getBuildingApartments(connection,buildingId);
  });
}
export async function getApartmentDetails(userId: string,buildingId: string,apartmentId: string): Promise<Apartment> {
  return withTransaction(async (connection) => {
    await requireApartmentBuildingAccess(connection,userId,buildingId);
    const apartment = await getApartmentById(connection,buildingId,apartmentId);
    if (!apartment) {
      throw new ApartmentServiceError("APARTMENT_NOT_FOUND", "Apartment not found", 404);
    }
    return apartment;
  });
}
export async function updateApartment(userId: string,buildingId: string,apartmentId: string,input: UpdateApartmentInput): Promise<Apartment> {
  return withTransaction(async (connection) => {
    const access = await requireApartmentBuildingAccess(connection,userId,buildingId);
    const existingApartment = await getApartmentForUpdate(connection,buildingId,apartmentId);
    if (!existingApartment) {
      throw new ApartmentServiceError("APARTMENT_NOT_FOUND", "Apartment not found", 404);
    }
    const updatedInput: CreateApartmentInput = {
      apartment_number: input.apartment_number ?? existingApartment.apartment_number,
      floor_number: input.floor_number ?? existingApartment.floor_number,
    };
    validateFloorNumber(
      updatedInput.floor_number,
      access.numberOfFloors
    );
    const hasChanges = updatedInput.apartment_number !== existingApartment.apartment_number || updatedInput.floor_number !== existingApartment.floor_number;
    if (!hasChanges) {
      return existingApartment;
    }
    await updateApartmentRecord(
      connection,
      buildingId,
      apartmentId,
      updatedInput
    );
    const updatedApartment = await getApartmentById(connection,buildingId,apartmentId);
    if (!updatedApartment) {
      throw new Error("Updated apartment could not be retrieved");
    }
    await createAuditLog(connection, {
      actorUserId: userId,
      buildingId,
      action: "APARTMENT_UPDATED",
      entityType: "APARTMENT",
      entityId: apartmentId,
      metadata: {
        before: {
          apartment_number: existingApartment.apartment_number,
          floor_number: existingApartment.floor_number,
        },
        after: {
          apartment_number: updatedApartment.apartment_number,
          floor_number: updatedApartment.floor_number,
        },
      },
    });
    return updatedApartment;
  });
}