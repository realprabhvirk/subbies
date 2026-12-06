"use client";

import { useState, useTransition } from "react";

import { Button } from "@/app/components/button";
import { Alert } from "@/app/components/alert";
import { acceptInvite } from "../actions";

export function AcceptInvite({ token, companyName }: { token: string; companyName: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}
      <Button
        type="button"
        size="lg"
        fullWidth
        pending={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await acceptInvite(token);
            if (r && !r.ok) setError(r.error);
          })
        }
      >
        Join {companyName}
      </Button>
    </div>
  );
}
