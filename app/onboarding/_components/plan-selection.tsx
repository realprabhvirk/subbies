"use client";

import { useEffect, useState, useTransition } from "react";

import { PlanCards, type BillingPlan } from "@/app/components/plan-cards";
import { startCheckout } from "@/app/dashboard/settings/billing-actions";
import { guardAction } from "@/app/components/guard-action";

export function PlanSelection({
  plans,
  heading,
  intro,
}: {
  plans: BillingPlan[];
  heading: string;
  intro: string;
}) {
  const [pending, startTransition] = useTransition();
  const [busyPlanId, setBusyPlanId] = useState<BillingPlan["id"] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Back from Stripe with the browser's Back button: the page can come back
  // from its cache with the plan's button still spinning. Reset it.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setBusyPlanId(null);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  const choosePlan = (planId: BillingPlan["id"]) => {
    setError(null);
    setBusyPlanId(planId);
    startTransition(async () => {
      // A dropped connection says so instead of spinning forever. Nothing is
      // charged until Stripe's own page, so a retry is always safe.
      const result = await guardAction(
        () => startCheckout(planId),
        (message) => ({ ok: false as const, error: message, url: undefined }),
        "Nothing has been charged",
        { signedIn: true },
      );
      if (!result.ok || !result.url) {
        setError(result.error ?? "Couldn't start checkout. Try again.");
        setBusyPlanId(null);
        return;
      }
      window.location.assign(result.url);
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg">{heading}</h2>
        <p className="mt-1 max-w-prose text-sm text-ink-muted">{intro}</p>
      </div>

      <PlanCards
        plans={plans}
        onChoose={choosePlan}
        busyPlanId={busyPlanId}
        disabled={pending}
        ctaLabel="Start"
      />

      {error && (
        <p className="rounded-md border border-expired-line bg-expired-bg/70 px-3 py-2 text-sm text-expired">
          {error}
        </p>
      )}
    </div>
  );
}
