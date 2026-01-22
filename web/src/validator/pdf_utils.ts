export async function extractTextFromPdf(file: File, maxPages = 10): Promise<string> {
  // Use legacy build for Next.js client
  const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // worker inlined (no separate worker file) - slower but simplest for MVP
  pdfjs.GlobalWorkerOptions.workerSrc = undefined;

  const ab = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: ab });
  const pdf = await loadingTask.promise;

  const pages = Math.min(pdf.numPages, maxPages);
  const chunks: string[] = [];
  for (let i = 1; i <= pages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strs = (content.items || []).map((it: any) => it.str).filter(Boolean);
    const txt = strs.join(" ");
    if (txt.trim()) chunks.push(txt);
  }
  return chunks.join("\n");
}

export function tryParseEmbeddedJson(text: string): any | null {
  const m = text.match(/BEGIN_JSON\s*(\{[\s\S]*?\})\s*END_JSON/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

export function detectDocType(text: string): string {
  const t = text.replace(/\s/g, "");
  if (t.includes("위험성평가")) return "위험성평가서";
  if (t.includes("TBM") || t.includes("작업전안전점검")) return "작업전 안전점검표(TBM)";
  if (t.includes("안전점검표") || t.includes("점검표")) return "안전점검표";
  return "안전점검표";
}

export function heuristicMap(text: string): any {
  const doc_type = detectDocType(text);

  const m = text.match(/(20\d{2})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
  let dateIso: string | null = null;
  if (m) {
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    dateIso = `${y.toString().padStart(4,"0")}-${mo.toString().padStart(2,"0")}-${d.toString().padStart(2,"0")}`;
  }
  const m2 = text.match(/\b([A-Z]{2,4}-\d{4}-\d{3,6})\b/);
  const doc_id = m2 ? m2[1] : null;

  const meta: any = { doc_id, site_name: null, created_date: dateIso };

  if (doc_type === "안전점검표") {
    meta.inspection_date = dateIso;
    const rows: any[] = [];
    text.split("\n").forEach((line) => {
      if (line.includes("미흡")) {
        rows.push({
          row_id: null,
          check_item: line.trim().slice(0, 80),
          result: "미흡",
          note: "",
          corrective_action: "",
          owner: "",
          due: "",
          status: ""
        });
      }
    });
    if (rows.length === 0) {
      rows.push({
        row_id: "I1",
        check_item: "점검 항목(자동추출 실패 - 데모용)",
        result: "보통",
        note: "",
        corrective_action: "",
        owner: "",
        due: "",
        status: ""
      });
    }
    return { doc_type, meta, table_rows: rows, attachments: { signatures: [], photos: [] } };
  }

  if (doc_type === "작업전 안전점검표(TBM)") {
    meta.tbm_date = dateIso;
    return { doc_type, meta, content: { work_plan: "", major_hazards: [], controls: [], ppe: [], worker_comments: "" }, attendance: [], attachments: { signatures: [], photos: [] } };
  }

  meta.work_date = dateIso;
  return { doc_type: "위험성평가서", meta, table_rows: [], summary: {}, attachments: { signatures: [], photos: [] } };
}
