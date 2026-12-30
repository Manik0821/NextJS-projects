import { NextResponse } from "next/server";
import { routeAIRequest } from "@/services/ai/ai-router.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { type, ...payload } = body;

    if (!type) {
      return NextResponse.json(
        { error: "AI request type is required" },
        { status: 400 }
      );
    }

    const result = await routeAIRequest(type, payload);

    return NextResponse.json(result, { status: 200 });
  } catch (error: any) {
    console.error("Central AI Router Error:", error);
    return NextResponse.json(
      { error: error.message || "Internal AI router error" },
      { status: 500 }
    );
  }
}
