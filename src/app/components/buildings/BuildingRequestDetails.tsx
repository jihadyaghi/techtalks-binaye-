
import type { BuildingRequest } from "@/types/buildings";
import BuildingIcon from "./BuildingIcon";
interface BuildingRequestDetailsProps {
  request: BuildingRequest;
}
export default function BuildingRequestDetails({request,}: BuildingRequestDetailsProps) {
  const fields = [
    {
      label: "Building Name",
      value: request.name,
    },
    {
      label: "City",
      value: request.city,
    },
    {
      label: "Area",
      value: request.area,
    },
    {
      label: "Street",
      value: request.street,
    },
    {
      label: "Building Number",
      value: request.building_number,
    },
    {
      label: "Number of Floors",
      value: request.number_of_floors,
    },
  ];
  return (
    <section className="rounded-2xl border border-[#e8ece9] bg-white p-6 shadow-sm sm:p-8">
      <div className="flex items-center gap-3 border-b border-[#e8ece9] pb-5">
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#e9f3ee] text-[#196e58]">
          <BuildingIcon name="building" size={23} />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-[#173b34]">
            Building Information
          </h2>
          <p className="mt-1 text-xs text-[#68766e]">
            Submitted building details
          </p>
        </div>
      </div>
      <dl className="mt-6 grid gap-6 sm:grid-cols-2">
        {fields.map((field) => (
          <div key={field.label}>
            <dt className="text-xs font-medium text-[#68766e]">
              {field.label}
            </dt>
            <dd className="mt-2 break-words text-sm font-semibold text-[#173b34]">
              {field.value ?? "Not provided"}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 border-t border-[#e8ece9] pt-6">
        <h3 className="text-xs font-medium text-[#68766e]">
          Description
        </h3>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#173b34]">
          {request.description || "No description provided."}
        </p>
      </div>
    </section>
  );
}
