import { NextResponse } from "next/server";
import { validateDoc } from "../../../src/validator/validator";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const text = body?.text;

    // rulesCfg는 일단 옵션으로 받게 해둠(없으면 {}로 테스트)
    const rulesCfg = body?.rulesCfg ?? {};

    if (!text || typeof text !== "string") {
      return NextResponse.json(
        { ok: false, error: "text(string)가 필요합니다." },
        { status: 400 }
      );
    }

    // 1) 구조화 먼저
    const url = new URL("/api/llm/structure", req.url);
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });

    const structured = await r.json();

    if (!structured?.ok) {
      return NextResponse.json(
        { ok: false, stage: "structure", ...structured },
        { status: 200 }
      );
    }

    const { classification, doc } = structured;

    // 2) validateDoc 실행
    let report: any;
    try {
      report = await Promise.resolve(validateDoc(doc, rulesCfg));
    } catch (e: any) {
      return NextResponse.json(
        {
          ok: false,
          stage: "validate",
          error: e?.message ?? String(e),
          hint:
            "validateDoc(doc, rulesCfg)에서 rulesCfg 형태가 필요할 수 있어요. rulesCfg를 어디서 가져오는지(src/lib 등) 찾아서 넣어주세요.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      classification,
      doc,
      report,
    });
  } catch (e: any) {
    console.error(e);
    return NextResponse.json(
      { ok: false, error: e?.message ?? String(e), name: e?.name },
      { status: 500 }
    );
  }
}
