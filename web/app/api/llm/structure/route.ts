import OpenAI from "openai";
import { NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";

/** 표준 문서 타입 */
const DocType = z.enum(["위험성평가서", "안전점검표", "작업전 안전 점검표(TBM)"]);

/** 분류 결과 (confidence는 optional) */
const ClassifySchema = z.object({
  doc_type: DocType,
  confidence: z.number().min(0).max(1).optional().default(0.7),
});

/** 공통 베이스 */
const Base = z.object({
  doc_type: DocType,
  meta: z.record(z.any()).default({}),
  attachments: z
    .object({
      signatures: z.array(z.any()).default([]),
      photos: z.array(z.any()).default([]),
    })
    .default({ signatures: [], photos: [] }),
});

/** 위험성평가서 */
const RiskSchema = Base.extend({
  doc_type: z.literal("위험성평가서"),
  table_rows: z
    .array(
      z.object({
        task: z.string().default(""),
        hazard: z.string().default(""),
        cause: z.string().default(""),
        existing_controls: z.string().default(""),
        additional_controls: z.string().default(""),
        likelihood: z.union([z.number(), z.string()]).optional().default(""),
        severity: z.union([z.number(), z.string()]).optional().default(""),
        risk_level: z.string().default(""),
      })
    )
    .default([]),
});

/** 안전점검표 (result는 흔들리므로 MVP에서는 string으로 완화) */
const InspectionSchema = Base.extend({
  doc_type: z.literal("안전점검표"),
  table_rows: z
    .array(
      z.object({
        check_item: z.string().default(""),
        result: z.string().default(""),
        note: z.string().default(""),
        corrective_action: z.string().default(""),
        owner: z.string().default(""),
        due: z.string().default(""),
        status: z.string().default(""),
      })
    )
    .default([]),
});

/** TBM */
const TBMSchema = Base.extend({
  doc_type: z.literal("작업전 안전 점검표(TBM)"),
  content: z
    .object({
      work_plan: z.string().default(""),
      major_hazards: z.array(z.string()).default([]),
      controls: z.array(z.string()).default([]),
      ppe: z.array(z.string()).default([]),
    })
    .default({ work_plan: "", major_hazards: [], controls: [], ppe: [] }),
  attendance: z
    .array(
      z.object({
        name: z.string().default(""),
        role: z.string().default(""),
        signed: z.boolean().optional(),
      })
    )
    .default([]),
});

function schemaFor(t: z.infer<typeof DocType>) {
  if (t === "위험성평가서") return RiskSchema;
  if (t === "안전점검표") return InspectionSchema;
  return TBMSchema;
}

function extractJson(text: string) {
  const m = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  return (m ? m[1] : text).trim();
}

/** 한국어 키 → 시스템 키 정규화(보험) */
function normalizeKoreanKeys(obj: any) {
  if (!obj || typeof obj !== "object") return obj;

  // 분류에서 자주 나오는 케이스
  if (!obj.doc_type && obj.문서유형) obj.doc_type = obj.문서유형;
  if (obj.신뢰도 != null && obj.confidence == null) obj.confidence = obj.신뢰도;

  // 안전점검표에서 자주 나오는 케이스
  if (!obj.table_rows && obj.점검항목) obj.table_rows = obj.점검항목;

  // 위험성평가서에서 자주 나오는 케이스(필요시 확장)
  if (!obj.table_rows && obj.위험요인목록) obj.table_rows = obj.위험요인목록;

  // 메타 수집(원하면)
  if (!obj.meta) obj.meta = {};
  if (obj.점검일 && !obj.meta.inspection_date) obj.meta.inspection_date = obj.점검일;
  if (obj.점검자 && !obj.meta.inspector_name) obj.meta.inspector_name = obj.점검자;

    // attachments가 배열로 오면(예: []) -> 우리가 쓰는 객체 형태로 교정
  if (Array.isArray(obj.attachments)) {
    obj.attachments = { signatures: [], photos: [] };
  }

  // attachments가 없으면 기본값 세팅(혹시 대비)
  if (!obj.attachments) {
    obj.attachments = { signatures: [], photos: [] };
  }

    // table_rows가 단일 객체로 오면 배열로 감싸기
  if (obj.table_rows && !Array.isArray(obj.table_rows)) {
    obj.table_rows = [obj.table_rows];
  }

  // doc_type 공백 제거
  if (typeof obj.doc_type === "string") obj.doc_type = obj.doc_type.trim();

  // attachments가 객체인데 내부 키가 없으면 보정
  if (obj.attachments && typeof obj.attachments === "object" && !Array.isArray(obj.attachments)) {
    if (!Array.isArray(obj.attachments.signatures)) obj.attachments.signatures = [];
    if (!Array.isArray(obj.attachments.photos)) obj.attachments.photos = [];
  }

  return obj;
}

/**
 * LLM → JSON → Zod safeParse
 * - 여기서 핵심: safeParse를 call로 바인딩해서 _zod 에러 방지
 */
async function llmJson<T>(
  openai: OpenAI,
  model: string,
  system: string,
  user: string,
  schema: z.ZodType<T>
) {
  const r = await openai.responses.create({
    model,
    input: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0,
  });

  const rawText = (r.output_text ?? "").trim();
  if (!rawText) throw new Error("LLM 응답(output_text)이 비었습니다.");

  const jsonStr = extractJson(rawText);

  let obj: any;
  try {
    obj = JSON.parse(jsonStr);
  } catch {
    const err: any = new Error("LLM이 JSON을 반환하지 않았습니다.");
    err.raw_text = rawText.slice(0, 800);
    throw err;
  }

  obj = normalizeKoreanKeys(obj);

  const safeParseFn = (schema as any).safeParse;
  if (typeof safeParseFn !== "function") {
    throw new Error("Internal: schema.safeParse is not a function");
  }

  const parsed = safeParseFn.call(schema, obj);
  if (!parsed.success) {
    const err: any = new Error("Zod validation failed");
    err.zod = parsed.error.issues;
    err.raw = obj;
    err.raw_text = rawText.slice(0, 800);
    throw err;
  }

  return parsed.data as T;
}

export async function GET() {
  return NextResponse.json({ ok: true, msg: "llm structure api alive" });
}

export async function POST(req: Request) {
  try {
    const { text } = await req.json().catch(() => ({ text: "" }));
    if (!text || typeof text !== "string") {
      return NextResponse.json({ ok: false, error: "text(string)가 필요합니다." }, { status: 400 });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { ok: false, error: "OPENAI_API_KEY가 .env.local에 없습니다. (저장 후 dev 서버 재시작 필요)" },
        { status: 500 }
      );
    }

    const openai = new OpenAI({ apiKey });
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const clipped = text.slice(0, 20000);

    // 1) 타입 분류 (키 이름 강하게 못 박기)
    const classification = await llmJson(
      openai,
      model,
      `너는 산업안전 문서 분류기다.
반드시 아래 형태의 JSON만 출력한다. 다른 키를 쓰지 마라.
{"doc_type":"안전점검표","confidence":0.9}
doc_type 값은 다음 중 하나만: "위험성평가서" | "안전점검표" | "작업전 안전 점검표(TBM)"`,
      clipped,
      ClassifySchema
    );

    // 2) 구조화
    const schema = schemaFor(classification.doc_type);
    if (!schema) throw new Error("Internal: schemaFor returned undefined");

    const doc = await llmJson(
      openai,
      model,
      `너는 산업안전 문서를 시스템 입력 JSON으로 변환하는 파서다.
반드시 JSON만 출력한다.
한국어 키(예: 문서유형, 점검항목) 절대 사용 금지. 아래 키만 사용한다.

[최상위 키]
doc_type, meta, attachments

[안전점검표일 때]
table_rows: 배열
row 키: check_item, result, note, corrective_action, owner, due, status

근거 없는 값은 빈 문자열/빈 배열로 둔다.`,
      clipped,
      schema
    );

    // doc_type을 분류 결과로 강제 고정 (보험)
    (doc as any).doc_type = classification.doc_type;

    return NextResponse.json({ ok: true, provider: "openai", classification, doc });
  } catch (e: any) {
    console.error(e);
    // MVP: 500 대신 원인을 JSON으로 내려서 바로 디버깅 가능하게
    return NextResponse.json(
      {
        ok: false,
        error: e?.message ?? String(e),
        name: e?.name,
        zod: e?.zod,
        raw: e?.raw,
        raw_text: e?.raw_text,
      },
      { status: 200 }
    );
  }
}
