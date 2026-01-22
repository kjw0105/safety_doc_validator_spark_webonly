'use client';
import React from 'react';

function Badge({ text }: { text: string }) {
  const bg = text === 'high' ? '#ffefef' : text === 'med' ? '#fff7e6' : '#eef6ff';
  const fg = text === 'high' ? '#c00' : text === 'med' ? '#a60' : '#06c';
  return <span style={{ padding: '2px 8px', borderRadius: 999, background: bg, color: fg, fontSize: 12, border: '1px solid rgba(0,0,0,0.06)' }}>{text.toUpperCase()}</span>;
}

export function ReportViewer({ report }: { report: any }) {
  if (!report) return null;
  const findings: any[] = report?.findings ?? [];
  const topFixes: any[] = report?.summary?.top_fixes ?? [];

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ padding: 12, border: '1px solid #ddd', borderRadius: 12, minWidth: 220 }}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>점수</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{report?.score?.overall ?? '-'}</div>
          <div style={{ fontSize: 12, opacity: 0.7 }}>{report?.doc?.doc_type ?? ''}</div>
        </div>
        <div style={{ padding: 12, border: '1px solid #ddd', borderRadius: 12, minWidth: 220 }}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>오류 건수</div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{report?.summary?.total_findings ?? 0}</div>
          <div style={{ fontSize: 12, opacity: 0.7 }}>
            high/med/low = {report?.summary?.high ?? 0}/{report?.summary?.med ?? 0}/{report?.summary?.low ?? 0}
          </div>
        </div>
      </div>

      <div style={{ padding: 12, border: '1px solid #ddd', borderRadius: 12 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>바로 고칠 것 Top 3</div>
        {topFixes.length === 0 ? <div style={{ opacity: 0.7 }}>없음</div> : (
          <ol style={{ margin: 0, paddingLeft: 18 }}>
            {topFixes.map((t, i) => (
              <li key={i} style={{ marginBottom: 8 }}>
                <div style={{ fontWeight: 600 }}>{t.title}</div>
                <div style={{ fontSize: 12, opacity: 0.85 }}>{t.why}</div>
                <div style={{ fontSize: 12, opacity: 0.7 }}>위치: <code>{t.where}</code></div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div style={{ padding: 12, border: '1px solid #ddd', borderRadius: 12, overflowX: 'auto' }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>검출 내역 (Findings)</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: 'left' }}>
              <th style={{ borderBottom: '1px solid #eee', padding: 8 }}>Severity</th>
              <th style={{ borderBottom: '1px solid #eee', padding: 8 }}>Category</th>
              <th style={{ borderBottom: '1px solid #eee', padding: 8 }}>Rule</th>
              <th style={{ borderBottom: '1px solid #eee', padding: 8 }}>Title</th>
              <th style={{ borderBottom: '1px solid #eee', padding: 8 }}>Path</th>
              <th style={{ borderBottom: '1px solid #eee', padding: 8 }}>Suggestion</th>
            </tr>
          </thead>
          <tbody>
            {findings.map((f, idx) => (
              <tr key={idx}>
                <td style={{ borderBottom: '1px solid #f3f3f3', padding: 8 }}><Badge text={f.severity} /></td>
                <td style={{ borderBottom: '1px solid #f3f3f3', padding: 8 }}>{f.category}</td>
                <td style={{ borderBottom: '1px solid #f3f3f3', padding: 8 }}><code>{f.rule_id}</code></td>
                <td style={{ borderBottom: '1px solid #f3f3f3', padding: 8 }}>{f.title}</td>
                <td style={{ borderBottom: '1px solid #f3f3f3', padding: 8 }}><code>{f.path}</code></td>
                <td style={{ borderBottom: '1px solid #f3f3f3', padding: 8 }}>{f.suggestion}</td>
              </tr>
            ))}
            {findings.length === 0 && (
              <tr><td colSpan={6} style={{ padding: 12, opacity: 0.7 }}>발견된 문제가 없습니다.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
