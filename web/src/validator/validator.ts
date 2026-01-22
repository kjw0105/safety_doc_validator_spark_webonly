export type Finding = {
  rule_id: string;
  category: "완전성" | "일관성" | "서식";
  severity: "high" | "med" | "low";
  title: string;
  message: string;
  path: string;
  location: { page: number | null; row_index: number | null };
  evidence: { excerpt: string | null; value: any };
  suggestion: string;
  confidence: number;
};

function isBlank(v: any): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim().length === 0;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return Object.keys(v).length === 0;
  return false;
}

function get(obj: any, path: string, defVal: any = undefined): any {
  const parts = path.split(".");
  let cur = obj;
  for (const p of parts) {
    if (!cur || typeof cur !== "object" || !(p in cur)) return defVal;
    cur = cur[p];
  }
  return cur;
}

function parseDate(s: any): Date | null {
  if (!s || typeof s !== "string") return null;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo, d));
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function makeFinding(
  rule_id: string,
  category: "완전성" | "일관성" | "서식",
  severity: "high" | "med" | "low",
  title: string,
  message: string,
  path: string,
  suggestion: string,
  evidence: any = { excerpt: null, value: null },
  location: any = { page: null, row_index: null },
  confidence = 0.9
): Finding {
  return {
    rule_id,
    category,
    severity,
    title,
    message,
    path,
    location,
    evidence,
    suggestion,
    confidence: Number(confidence),
  };
}

export function validateDoc(doc: any, rulesCfg: any): any {
  const doc_type = doc?.doc_type ?? "UNKNOWN";
  const meta = (doc?.meta && typeof doc.meta === "object") ? doc.meta : {};
  const findings: Finding[] = [];

  // ---- Completeness ----
  if (doc_type === "위험성평가서") {
    const sigs = get(doc, "attachments.signatures", []);
    if (isBlank(sigs)) {
      findings.push(makeFinding(
        "C-RA-001","완전성","high",
        "서명/확인란 누락(필수)",
        "위험성평가서에 서명/확인란이 없거나 비어 있습니다.",
        "attachments.signatures",
        "관리감독자/작성자/확인자 서명(이름+서명)을 1개 이상 포함하세요.",
        { excerpt: null, value: sigs },
        { page: null, row_index: null },
        0.95
      ));
    }

    const rows = doc?.table_rows ?? [];
    const requiredRowFields = ["task","hazard","cause","existing_controls","likelihood","severity","risk_level"];
    if (!Array.isArray(rows) || rows.length === 0) {
      findings.push(makeFinding(
        "C-RA-002","완전성","high",
        "평가 항목(행) 누락",
        "위험성평가서에 평가 항목(행)이 없습니다.",
        "table_rows",
        "최소 1개 이상의 위험성 평가 항목(작업/위험요인/원인/조치/점수)을 입력하세요.",
        { excerpt: null, value: rows },
        { page: null, row_index: null },
        0.9
      ));
    } else {
      rows.forEach((r: any, idx: number) => {
        requiredRowFields.forEach((f) => {
          const val = (r && typeof r === "object") ? r[f] : null;
          if (isBlank(val)) {
            findings.push(makeFinding(
              "C-RA-002","완전성","high",
              "행 필수 필드 누락",
              `평가 항목 ${idx+1}행에서 '${f}' 값이 누락되었습니다.`,
              `table_rows[${idx}].${f}`,
              `해당 행의 '${f}' 값을 입력하세요.`,
              { excerpt: null, value: val },
              { page: null, row_index: idx },
              0.9
            ));
          }
        });
      });
    }
  }

  if (doc_type === "안전점검표") {
    if (isBlank(meta?.inspection_date) || isBlank(meta?.inspector_name)) {
      findings.push(makeFinding(
        "C-IN-001","완전성","high",
        "점검일/점검자 누락",
        "안전점검표의 점검일 또는 점검자가 누락되었습니다.",
        "meta.inspection_date|meta.inspector_name",
        "점검일(YYYY-MM-DD)과 점검자 이름을 입력하세요.",
        { excerpt: null, value: { inspection_date: meta?.inspection_date, inspector_name: meta?.inspector_name } },
        { page: null, row_index: null },
        0.95
      ));
    }

    const rows = doc?.table_rows ?? [];
    if (!Array.isArray(rows) || rows.length === 0) {
      findings.push(makeFinding(
        "C-IN-002","완전성","med",
        "점검 항목(행) 누락",
        "안전점검표에 점검 항목(행)이 없습니다.",
        "table_rows",
        "최소 1개 이상의 점검 항목을 입력하세요.",
        { excerpt: null, value: rows },
        { page: null, row_index: null },
        0.9
      ));
    } else {
      rows.forEach((r: any, idx: number) => {
        const result = (r && typeof r === "object") ? r.result : null;
        if (result === "미흡") {
          const note = (r && typeof r === "object") ? r.note : null;
          if (isBlank(note)) {
            findings.push(makeFinding(
              "C-IN-002","완전성","med",
              "미흡인데 비고 누락",
              "점검결과가 '미흡'인데 비고(note)가 비어 있습니다.",
              `table_rows[${idx}].note`,
              "미흡 사유/사진 참조/즉시조치 여부 등 비고를 입력하세요.",
              { excerpt: null, value: note },
              { page: null, row_index: idx },
              0.9
            ));
          }
        }
      });
    }

    const sigs = get(doc, "attachments.signatures", []);
    if (isBlank(sigs)) {
      findings.push(makeFinding(
        "C-IN-003","완전성","med",
        "서명/확인란 누락",
        "안전점검표에 서명/확인란이 없거나 비어 있습니다.",
        "attachments.signatures",
        "점검자/관리자 서명을 1개 이상 포함하세요.",
        { excerpt: null, value: sigs },
        { page: null, row_index: null },
        0.9
      ));
    }
  }

  if (doc_type === "작업전 안전점검표(TBM)") {
    if (isBlank(meta?.tbm_date) || isBlank(meta?.supervisor_name)) {
      findings.push(makeFinding(
        "C-TBM-001","완전성","high",
        "TBM 일자/감독자 누락",
        "TBM 문서에 TBM 일자 또는 감독자가 누락되었습니다.",
        "meta.tbm_date|meta.supervisor_name",
        "TBM 일자(YYYY-MM-DD)와 감독자 이름을 입력하세요.",
        { excerpt: null, value: { tbm_date: meta?.tbm_date, supervisor_name: meta?.supervisor_name } },
        { page: null, row_index: null },
        0.95
      ));
    }

    const hazards = get(doc, "content.major_hazards", []);
    if (isBlank(hazards)) {
      findings.push(makeFinding(
        "C-TBM-002","완전성","med",
        "주요 위험요인 누락",
        "TBM 문서에 주요 위험요인이 없습니다.",
        "content.major_hazards",
        "최소 1개 이상의 주요 위험요인을 입력하세요.",
        { excerpt: null, value: hazards },
        { page: null, row_index: null },
        0.9
      ));
    }

    const sigs = get(doc, "attachments.signatures", []);
    if (isBlank(sigs)) {
      findings.push(makeFinding(
        "C-TBM-003","완전성","high",
        "책임자 서명/확인란 누락(필수)",
        "TBM 문서에 책임자 서명/확인란이 없거나 비어 있습니다.",
        "attachments.signatures",
        "현장소장/반장 등 책임자 서명/확인란(이름+서명)을 1개 이상 포함하세요.",
        { excerpt: null, value: sigs },
        { page: null, row_index: null },
        0.95
      ));
    }
  }

  // ---- Consistency ----
  if (doc_type === "위험성평가서") {
    const created = parseDate(meta?.created_date);
    const work = parseDate(meta?.work_date);
    if (created && work && created.getTime() > work.getTime()) {
      findings.push(makeFinding(
        "K-RA-001","일관성","high",
        "작성일/작업일 순서 오류",
        `작성일(${meta?.created_date})이 작업일(${meta?.work_date})보다 늦습니다.`,
        "meta.created_date|meta.work_date",
        "작성일과 작업일을 확인하여 날짜 순서를 맞추세요.",
        { excerpt: null, value: { created_date: meta?.created_date, work_date: meta?.work_date } },
        { page: null, row_index: null },
        0.9
      ));
    }

    const rows = doc?.table_rows ?? [];
    if (created && work && Array.isArray(rows)) {
      rows.forEach((r: any, idx: number) => {
        const due = parseDate(r?.action_due);
        if (due && work && work.getTime() > due.getTime()) {
          findings.push(makeFinding(
            "K-RA-002","일관성","med",
            "조치기한이 작업일보다 이릅니다",
            `조치기한(${r?.action_due})이 작업일(${meta?.work_date})보다 이릅니다.`,
            `table_rows[${idx}].action_due|meta.work_date`,
            "조치기한을 작업일 이후로 설정하거나 날짜를 확인하세요.",
            { excerpt: null, value: { action_due: r?.action_due, work_date: meta?.work_date } },
            { page: null, row_index: idx },
            0.85
          ));
        }
      });
    }
  }

  // ---- Generic doc_id format ----
  const doc_id = meta?.doc_id;
  if (!isBlank(doc_id) && typeof doc_id === "string") {
    const pattern = /^[A-Z]{2,4}-\d{4}-\d{3,6}$/;
    if (!pattern.test(doc_id.trim())) {
      findings.push(makeFinding(
        "K-GEN-001","일관성","low",
        "문서번호 형식 불일치",
        `문서번호(doc_id) '${doc_id}'가 권장 형식과 다릅니다.`,
        "meta.doc_id",
        "문서번호를 예: RA-2026-0001 처럼 'TYPE-YYYY-NNNN' 형식으로 맞추세요.",
        { excerpt: null, value: doc_id },
        { page: null, row_index: null },
        0.8
      ));
    }
  }

  // ---- Scoring ----
  const scoreCfg = rulesCfg?.scoring ?? { base: 100, deductions: { high: 12, med: 7, low: 3 }, min: 0, max: 100 };
  const base = Number(scoreCfg.base ?? 100);
  const dedMap = scoreCfg.deductions ?? { high: 12, med: 7, low: 3 };

  const dedByRule: Record<string, number> = {};
  findings.forEach((f) => {
    const key = `${f.rule_id}|${f.severity}`;
    dedByRule[key] = (dedByRule[key] ?? 0) + 1;
  });

  const deductions: any[] = [];
  let totalDed = 0;
  const byCat: any = { "완전성": 0, "일관성": 0, "서식": 0 };

  Object.entries(dedByRule).forEach(([k, cnt]) => {
    const [rule_id, sev] = k.split("|");
    const pts = Number(dedMap[sev as any] ?? 0) * Number(cnt);
    deductions.push({ rule_id, severity: sev, points: pts, count: cnt });
    totalDed += pts;
  });

  findings.forEach((f) => {
    const pts = Number(dedMap[f.severity as any] ?? 0);
    byCat[f.category] = (byCat[f.category] ?? 0) + pts;
  });

  const overall = Math.max(Number(scoreCfg.min ?? 0), Math.min(Number(scoreCfg.max ?? 100), base - totalDed));

  const summary = {
    total_findings: findings.length,
    high: findings.filter(f => f.severity === "high").length,
    med: findings.filter(f => f.severity === "med").length,
    low: findings.filter(f => f.severity === "low").length,
    top_fixes: findings
      .slice()
      .sort((a,b) => ({high:0,med:1,low:2}[a.severity]-({high:0,med:1,low:2}[b.severity] as any)))
      .slice(0,3)
      .map(f => ({ title: f.title, why: f.message, where: f.path })),
  };

  const report = {
    report_version: "mvp-1.0",
    generated_at: new Date().toISOString(),
    doc: {
      doc_type,
      doc_id: meta?.doc_id ?? null,
      site_name: meta?.site_name ?? null,
      created_date: meta?.created_date ?? null,
    },
    source: { input_type: "local", filename: null, pages: null },
    score: { overall, by_category: byCat, deductions },
    summary,
    findings,
    normalized_doc: { enabled: true, data: doc },
  };

  return report;
}
