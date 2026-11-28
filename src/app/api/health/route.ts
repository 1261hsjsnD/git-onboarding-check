import { NextResponse } from "next/server";
import { RULE_VERSION } from "@/config/limits";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ status: "ok", ruleVersion: RULE_VERSION, time: new Date().toISOString() });
}
