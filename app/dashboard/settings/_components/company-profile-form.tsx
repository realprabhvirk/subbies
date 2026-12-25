"use client";

import { useActionState, useCallback, useEffect, useMemo, useState } from "react";
import { CircleCheck } from "lucide-react";

import { Button } from "@/app/components/button";
import { Input } from "@/app/components/input";
import { PhoneField } from "@/app/components/smart-fields";
import { DraftNotice } from "@/app/components/draft-notice";
import { guardAction } from "@/app/components/guard-action";
import { useFormDraft, useLeaveGuard } from "@/app/components/use-form-draft";
import { formatPhone } from "@/lib/input/phone";
import { cleanText } from "@/lib/input/text";
import type { Company } from "@/lib/types";
import { updateCompanyProfile, type CompanyProfileState } from "../actions";

export function CompanyProfileForm({ company }: { company: Company }) {
  const [state, formAction, pending] = useActionState<
    CompanyProfileState | null,
    FormData
  >(
    (prev, formData) =>
      guardAction(
        () => updateCompanyProfile(prev, formData),
        (error) => ({ ok: false, error }),
        "Your changes are still here",
        { signedIn: true },
      ),
    null,
  );

  // What's saved on the server right now. When the page revalidates after a
  // save (or after someone else's edit), this moves and the form follows.
  const saved = useMemo(
    () => ({
      name: company.name,
      address: company.address ?? "",
      phone: formatPhone(company.phone),
    }),
    [company.name, company.address, company.phone],
  );
  const [values, setValues] = useState(saved);
  const [seenSaved, setSeenSaved] = useState(saved);
  if (saved !== seenSaved) {
    setSeenSaved(saved);
    // Server data changed: take it, unless there are unsaved edits in progress.
    const editing =
      values.name !== seenSaved.name || values.address !== seenSaved.address || values.phone !== seenSaved.phone;
    if (!editing) setValues(saved);
  }

  const restore = useCallback((d: typeof saved) => {
    setValues({ name: String(d.name ?? ""), address: String(d.address ?? ""), phone: String(d.phone ?? "") });
  }, []);
  const draft = useFormDraft({
    form: "company-profile",
    scope: company.id,
    values,
    initial: saved,
    onRestore: restore,
  });
  useLeaveGuard(draft.dirty || pending);
  const { resume: resumeDraft, clear: clearDraft } = draft;
  useEffect(() => {
    if (!state) return;
    if (state.ok) clearDraft();
    else resumeDraft();
  }, [state, clearDraft, resumeDraft]);

  // Show a transient "Saved" note, derived from the action result rather than
  // set from inside an effect.
  const [dismissed, setDismissed] = useState<CompanyProfileState | null>(null);
  const justSaved = state?.ok === true && state !== dismissed;

  useEffect(() => {
    if (!justSaved) return;
    const t = setTimeout(() => setDismissed(state), 3000);
    return () => clearTimeout(t);
  }, [justSaved, state]);

  return (
    <form action={formAction} className="space-y-4 rounded-card border border-line bg-surface p-5 sm:p-6">
      <DraftNotice restored={draft.restored} onDiscard={draft.discard} onDismiss={draft.dismiss} />
      <Input
        id="name"
        name="name"
        type="text"
        required
        maxLength={120}
        value={values.name}
        onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
        onBlur={() => setValues((v) => ({ ...v, name: cleanText(v.name) }))}
        label="Company name"
        error={state?.fieldErrors?.name}
      />

      <Input
        id="address"
        name="address"
        type="text"
        maxLength={250}
        value={values.address}
        onChange={(e) => setValues((v) => ({ ...v, address: e.target.value }))}
        onBlur={() => setValues((v) => ({ ...v, address: cleanText(v.address) }))}
        label={
          <>
            Address{" "}
            <span className="font-normal text-ink-subtle">(optional)</span>
          </>
        }
        error={state?.fieldErrors?.address}
      />

      <PhoneField
        id="phone"
        name="phone"
        placeholder="02 9876 5432"
        value={values.phone}
        onValueChange={(phone) => setValues((v) => ({ ...v, phone }))}
        label={
          <>
            Phone{" "}
            <span className="font-normal text-ink-subtle">(optional)</span>
          </>
        }
        error={state?.fieldErrors?.phone}
      />

      {state?.error && (
        <p className="rounded-md border border-expired-line bg-expired-bg/70 px-3 py-2 text-sm text-expired">
          {state.error}
        </p>
      )}

      <div className="flex items-center gap-3 pt-1">
        <Button type="submit" pending={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
        {justSaved && (
          <span className="inline-flex items-center gap-1.5 text-sm text-approved">
            <CircleCheck className="h-4 w-4" strokeWidth={2} aria-hidden />
            Saved
          </span>
        )}
      </div>
    </form>
  );
}
