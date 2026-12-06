
"use client";
import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import BuildingIcon from "../BuildingIcon";
import { ApiClientError } from "@/lib/api/client";

interface ReviewDialogProps {
  title: string;
  description: string;
  variant: "approve" | "reject";
  submitLabel: string;
  canSubmit: boolean;
  children: ReactNode;
  onClose: () => void;
  onSubmit: () => Promise<void>;
  onRefresh: () => void;
}
export default function ReviewDialog({
  title,
  description,
  variant,
  submitLabel,
  canSubmit,
  children,
  onClose,
  onSubmit,
  onRefresh,
}: ReviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const titleId = useId();
  const descriptionId = useId();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [requiresRefresh, setRequiresRefresh] = useState(false);
  const isApproval = variant === "approve";
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog.open) {
        dialog.close();
      }
    };
  }, []);
  function handleClose() {
    if (submitting.current) return;
    onClose();
  }
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !canSubmit || requiresRefresh) {
      return;
    }
    submitting.current = true;
    setLoading(true);
    setError("");
    try {
      await onSubmit();
    } 
    catch (error) {
      if (error instanceof ApiClientError) {
        setError(error.message);
        if (error.status === 409 && error.code !== "APPROVAL_BUSY") {
          setRequiresRefresh(true);
        }
        if (error.status === 401 || error.status === 403) {
          setRequiresRefresh(true);
        }
      } 
      else {
        setError("Unable to complete this action. Refresh the request before trying again.");
        setRequiresRefresh(true);
      }
    } 
    finally {
      submitting.current = false;
      setLoading(false);
    }
  }
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border border-[#e8ece9] bg-white p-0 text-[#173b34] shadow-xl backdrop:bg-black/45">
      <form
        noValidate
        onSubmit={handleSubmit}
        aria-busy={loading}
        className="p-6 sm:p-8">
        <div
          className={`grid h-14 w-14 place-items-center rounded-full ${
            isApproval ? "bg-[#e9f3ee] text-[#196e58]" : "bg-red-100 text-red-600"}`}>
          <BuildingIcon name={isApproval ? "shield" : "alert"} size={28}/>
        </div>
        <h2 id={titleId} className="mt-5 text-xl font-semibold">
          {title}
        </h2>
        <p id={descriptionId} className="mt-3 text-sm leading-relaxed text-[#68766e]">
          {description}
        </p>
        {error && (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-700">
              {error}
            </p>
            {requiresRefresh && (
              <button
                type="button"
                disabled={loading}
                onClick={onRefresh}
                className="mt-3 text-sm font-semibold text-red-700 underline">
                Refresh Request Details
              </button>
            )}
          </div>
        )}
        <fieldset disabled={loading || requiresRefresh} className="mt-6 space-y-5">
          {children}
        </fieldset>
        <div className="mt-7 flex flex-col-reverse gap-3 border-t border-[#e8ece9] pt-6 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={loading}
            onClick={handleClose}
            className="rounded-lg border border-[#dce5df] px-5 py-3 text-sm font-medium text-[#68766e] hover:bg-[#f8faf8] disabled:cursor-not-allowed disabled:opacity-50">
            Cancel
          </button>
          <button
            type="submit"
            disabled={ loading || !canSubmit || requiresRefresh}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
              isApproval ? "bg-[#1a6b57] hover:bg-[#155947]" : "bg-red-600 hover:bg-red-700"}`}>
            {loading ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"/>
                Processing...
              </>
            ) : (
              submitLabel
            )}
          </button>
        </div>
      </form>
    </dialog>
  );
}