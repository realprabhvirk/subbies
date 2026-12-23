import { UserX } from "lucide-react";

import { Logo } from "@/app/components/logo";
import { SignOutButton } from "./sign-out-button";

/**
 * A team member whose seat is paused: the company's plan now has fewer seats
 * than people (a downgrade). Nothing of theirs or the company's is deleted;
 * access comes back on its own once a seat frees up or the plan goes up.
 */
export function SeatPaused({ companyName, seatLimit }: { companyName: string; seatLimit: number | null }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="flex items-center justify-between">
        <Logo />
        <SignOutButton variant="inline" />
      </div>
      <div className="mt-12 border-b border-line pb-8">
        <p className="label-caps flex items-center gap-1.5 text-ink-muted">
          <UserX className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
          Seat paused
        </p>
        <h1 className="mt-3 text-3xl sm:text-4xl">Your seat on {companyName} is paused</h1>
        <p className="mt-3 text-base text-ink-muted">
          {companyName}&apos;s plan now includes {seatLimit === 1 ? "1 user" : seatLimit ? `${seatLimit} users` : "fewer users"}, and
          the team is bigger than that. Nothing has been deleted. Your access comes back as soon as the account owner
          frees up a seat or moves to a bigger plan. Ask them, then reload this page.
        </p>
      </div>
    </main>
  );
}
