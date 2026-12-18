"use client";
import type {ResidentApartment} from "@/lib/financial/types";

type Props = {
  apartments: ResidentApartment[];
  selectedApartmentId: string;
  onChange: (apartmentId: string) => void;
  loading?: boolean;
};
export default function ResidentApartmentSelector({apartments,selectedApartmentId,onChange,loading = false}: Props) {
  if (apartments.length <= 1) {
    return null;
  }
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e4e9e6] bg-[#f8faf9] p-5">
      <div>
        <h2 className="text-sm font-semibold text-[#173b34]">
          Select Apartment
        </h2>
        <p className="mt-1 text-xs text-[#77857d]">
          Choose one of your authorized apartments.
        </p>
      </div>
      <div className="w-full sm:w-auto">
        <label htmlFor="resident-apartment" className="sr-only">
          Apartment
        </label>
        <select
          id="resident-apartment"
          value={selectedApartmentId}
          disabled={loading}
          onChange={(event) => onChange(event.target.value)
          }
          className="w-full rounded-xl border border-[#dce6df] bg-white px-4 py-2.5 text-sm font-medium text-[#173b34] outline-none focus:ring-2 focus:ring-[#1c765a]/20">
          {apartments.map((apartment) => (
            <option key={apartment.apartmentId} value={apartment.apartmentId}>
              Apartment {apartment.apartmentNumber}
              {apartment.floor !== null ? ` - Floor ${apartment.floor}` : ""}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}