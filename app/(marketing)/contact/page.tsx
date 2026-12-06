import type { Metadata } from "next";

import { MessageSquareText, Building2, HardHat } from "lucide-react";

import { Band, Glow, H1 } from "../_components/ui";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the Subbies team.",
};

export default function ContactPage() {
  return (
    <Band tone="canvas" className="relative isolate overflow-hidden" innerClassName="py-14 sm:py-20 lg:py-24">
      <Glow className="-right-24 top-24 h-96 w-96" />
      <Glow tone="soft" className="-left-32 bottom-0 h-80 w-80" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
        <div>
          <p className="rise label-caps eyebrow-dot mb-5 text-brand">Contact</p>
          <h1 className={`rise ${H1}`}>
            Talk to <span className="text-brand">us.</span>
          </h1>
          <p className="rise mt-5 max-w-[30rem] text-lg text-ink-muted [--anim-delay:120ms]">
            Send a note. We reply personally.
          </p>
          <ul className="rise mt-9 max-w-[30rem] space-y-3 text-base [--anim-delay:200ms]">
            <li className="flex gap-4 rounded-lg border border-line bg-surface p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white">
                <MessageSquareText className="h-5 w-5" strokeWidth={2} aria-hidden />
              </span>
              <span>
                <span className="block font-semibold">Questions before you sign up?</span>
                <span className="text-ink-muted">Ask anything. A real person replies.</span>
              </span>
            </li>
            <li className="flex gap-4 rounded-lg border border-line bg-surface p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-tint text-brand">
                <Building2 className="h-5 w-5" strokeWidth={2} aria-hidden />
              </span>
              <span>
                <span className="block font-semibold">Already a customer?</span>
                <span className="text-ink-muted">Use this form too. Include your company name.</span>
              </span>
            </li>
            <li className="flex gap-4 rounded-lg border border-line bg-surface p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-tint text-brand">
                <HardHat className="h-5 w-5" strokeWidth={2} aria-hidden />
              </span>
              <span>
                <span className="block font-semibold">A contractor with an upload link?</span>
                <span className="text-ink-muted">Reply to the email the company sent you. They manage your request.</span>
              </span>
            </li>
          </ul>
        </div>
        <ContactForm />
      </div>
    </Band>
  );
}
