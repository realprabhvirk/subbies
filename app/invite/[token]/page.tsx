import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthShell } from "@/app/components/auth-shell";
import { AuthHeading } from "@/app/components/auth-heading";
import { Alert } from "@/app/components/alert";
import { SignOutButton } from "@/app/dashboard/_components/sign-out-button";
import { getCompanyContext, getUser } from "@/lib/supabase/dal";
import { isInviteToken } from "@/lib/team/tokens";
import { cleanPastedToken } from "@/lib/input/token";
import { loadInviteByToken } from "@/lib/team/invite-lookup";
import { ROLE_LABEL } from "@/lib/team/roles";
import { AcceptInvite } from "./_components/accept-invite";
import { InviteSignup } from "./_components/invite-signup";

export const metadata: Metadata = {
  title: "Team invite",
  robots: { index: false, follow: false },
};

function Problem({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <AuthShell>
      <AuthHeading title={title} />
      <div className="space-y-4 text-sm text-ink-muted">{children}</div>
    </AuthShell>
  );
}

export default async function InvitePage(props: PageProps<"/invite/[token]">) {
  // A link copied with a trailing "." or ")" still works: the wrapping is
  // peeled off, then the token must match exactly as before.
  const token = cleanPastedToken((await props.params).token);
  if (!isInviteToken(token)) {
    return <Problem title="This invite link isn't valid">Check you copied the whole link, or ask for a new invite.</Problem>;
  }

  const loadViewer = async () => {
    const user = await getUser();
    return { user, context: user ? await getCompanyContext() : null };
  };
  const [invite, { user, context }] = await Promise.all([loadInviteByToken(token), loadViewer()]);
  if (!invite) {
    return <Problem title="This invite link isn't valid">It may have been replaced by a newer invite. Ask for a new one.</Problem>;
  }

  if (invite.state === "accepted") {
    if (context?.company.id === invite.companyId) redirect("/dashboard");
    return <Problem title="This invite has already been used">If it was meant for you, log in with the invited email address.</Problem>;
  }
  if (invite.state === "revoked") {
    return <Problem title="This invite was cancelled">Ask {invite.companyName} to send you a new one.</Problem>;
  }
  if (invite.state === "expired") {
    return <Problem title="This invite has expired">Invites last 7 days. Ask {invite.companyName} to send it again.</Problem>;
  }

  const roleText = ROLE_LABEL[invite.role].toLowerCase();
  const heading = `Join ${invite.companyName}`;
  const description = (
    <>
      You&apos;ve been invited to join <span className="font-medium text-ink">{invite.companyName}</span> on Subbies as
      a {roleText}.
    </>
  );

  if (!user) {
    return (
      <AuthShell>
        <AuthHeading title={heading} description={description} />
        <InviteSignup token={token} email={invite.email} />
      </AuthShell>
    );
  }

  const signedInAs = (user.email ?? "").toLowerCase();
  if (signedInAs !== invite.email) {
    return (
      <AuthShell>
        <AuthHeading title={heading} description={description} />
        <Alert tone="info">
          You&apos;re signed in as {user.email ?? "another account"}, but this invite is for {invite.email}. Sign out,
          then open the link again.
        </Alert>
        <div className="mt-6">
          <SignOutButton variant="inline" />
        </div>
      </AuthShell>
    );
  }

  if (context) {
    return (
      <AuthShell>
        <AuthHeading title={heading} description={description} />
        <Alert tone="info">
          Your account already belongs to {context.company.name}. For now an account can only belong to one company.
          Ask {invite.companyName} to invite a different email address.
        </Alert>
        <p className="mt-6 text-sm">
          <Link href="/dashboard" className="font-semibold text-brand hover:underline">
            Go to your dashboard
          </Link>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <AuthHeading title={heading} description={description} />
      <AcceptInvite token={token} companyName={invite.companyName} />
    </AuthShell>
  );
}
