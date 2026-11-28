import { NextResponse } from "next/server";

export function problem(status: number, code: string, title: string, detail: string, retryAfterSeconds?: number) {
  const response = NextResponse.json(
    {
      type: `https://git-onboarding-check.local/problems/${code.toLowerCase()}`,
      title,
      status,
      detail,
      code
    },
    { status, headers: { "content-type": "application/problem+json" } }
  );
  if (retryAfterSeconds) response.headers.set("retry-after", String(retryAfterSeconds));
  return response;
}
