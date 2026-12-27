"use client";

import { Button, LinkButton, StepPage } from "@/components/ui";

/** If a page breaks, say so plainly and offer a way on. The deal itself is safe on the server. */
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <StepPage title="This page had a problem" lead="Your deals and money are not affected.">
      <div className="flex flex-wrap gap-3">
        <Button onClick={reset}>Try again</Button>
        <LinkButton href="/" quiet>
          Go to your deals
        </LinkButton>
      </div>
    </StepPage>
  );
}
