'use client';
import React, { useEffect, useMemo, useState } from 'react';
import rules from '../src/validator/validation_rules_mvp.json';
import { validateDoc } from '../src/validator/validator';
import { extractTextFromPdf, tryParseEmbeddedJson, heuristicMap } from '../src/validator/pdf_utils';
import { ensureAnonAuth } from '../src/lib/auth';
import { db } from '../src/lib/firebase';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { ReportViewer } from './components/ReportViewer';

type Mode = 'PDF' | 'JSON';

export default function Page() {
  const [uid, setUid] = useState('');
  const [mode, setMode] = useState<Mode>('PDF');
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState('');
  const [structured, setStructured] = useState<any>(null);
  const [report, setReport] = useState<any>(null);

  useEffect(() => { ensureAnonAuth().then(setUid).catch(console.error); }, []);

  const canRun = useMemo(() => !!file && !!uid && !parsing, [file, uid, parsing]);

  async function runValidation() {
    if (!file) return;
    setError('');
    setParsing(true);
    setStructured(null);
    setReport(null);

    try {
      let docJson: any = null;

      if (mode === 'JSON' || file.name.toLowerCase().endsWith('.json')) {
        const txt = await file.text();
        docJson = JSON.parse(txt);
      } else {
        const text = await extractTextFromPdf(file, 10);
        docJson = tryParseEmbeddedJson(text) || heuristicMap(text);
      }

      setStructured(docJson);
      const rep = validateDoc(docJson, rules as any);
      rep.source = { input_type: 'local', filename: file.name, pages: null };
      setReport(rep);

      // Optional: save summary + findings to Firestore (Spark OK)
      const jobId = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
      await setDoc(doc(db, 'validationJobs', jobId), {
        uid,
        jobId,
        filename: file.name,
        docType: rep?.doc?.doc_type ?? null,
        scoreOverall: rep?.score?.overall ?? null,
        findingsCount: rep?.summary?.total_findings ?? null,
        createdAt: serverTimestamp(),
        report: rep, // small JSON; keep under 1MB
      });

    } catch (e: any) {
      setError(e?.message ?? String(e));
    } finally {
      setParsing(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section style={{ padding: 12, border: '1px solid #ddd', borderRadius: 12 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>업로드(로컬 처리)</div>
        <div style={{ fontSize: 13, opacity: 0.8, marginBottom: 10 }}>
          무료(Spark) 제한 때문에 <b>Storage/Functions 없이</b> 브라우저에서 PDF/JSON을 파싱하고 검증합니다.
          (파일은 서버로 업로드하지 않음)
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="radio" checked={mode==='PDF'} onChange={() => setMode('PDF')} />
            PDF
          </label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="radio" checked={mode==='JSON'} onChange={() => setMode('JSON')} />
            JSON
          </label>

          <input type="file" accept={mode==='PDF' ? '.pdf' : '.json'} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <button onClick={runValidation} disabled={!canRun} style={{
            padding: '8px 12px', borderRadius: 10, border: '1px solid #222',
            background: canRun ? '#222' : '#999', color: '#fff', cursor: canRun ? 'pointer' : 'not-allowed'
          }}>
            {parsing ? '처리 중…' : '검증 실행'}
          </button>
        </div>

        <div style={{ marginTop: 10, fontSize: 12, opacity: 0.75 }}>uid: <code>{uid || '(signing in...)'}</code></div>
        {error && <div style={{ marginTop: 8, color: 'crimson' }}>error: {error}</div>}
      </section>

      {structured && (
        <section style={{ padding: 12, border: '1px solid #ddd', borderRadius: 12, overflowX: 'auto' }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>구조화(JSON)</div>
          <pre style={{ margin: 0, fontSize: 12, whiteSpace: 'pre-wrap' }}>{JSON.stringify(structured, null, 2)}</pre>
        </section>
      )}

      {report && (
        <section style={{ padding: 12, border: '1px solid #ddd', borderRadius: 12 }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>검증 리포트</div>
          <ReportViewer report={report} />
        </section>
      )}

      <section style={{ padding: 12, border: '1px solid #ddd', borderRadius: 12 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>PDF 데모 팁</div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.5 }}>
          <li>스캔 PDF는 텍스트 추출이 약할 수 있습니다(이 경우 OCR은 유료가 될 수 있음).</li>
          <li>프로토타입 데모를 확실히 하려면 PDF 텍스트에 <code>BEGIN_JSON</code> ~ <code>END_JSON</code>로 구조화 JSON을 삽입하면 100% 정확히 매핑됩니다.</li>
        </ul>
      </section>
    </div>
  );
}
