export const metadata = { title: "Safety Doc Validator (Spark)", description: "Client-side validation + Firestore log" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body style={{ fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Arial", margin: 0 }}>
        <div style={{ maxWidth: 980, margin: "0 auto", padding: 16 }}>
          <header style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
            <h1 style={{ margin: 0, fontSize: 22 }}>AI 안전문서 검증 (무료/Spark 웹 MVP)</h1>
            <div style={{ fontSize: 12, opacity: 0.7 }}>PDF/JSON은 브라우저에서만 처리(서버 업로드 없음)</div>
          </header>
          <hr style={{ margin: "16px 0" }} />
          {children}
        </div>
      </body>
    </html>
  );
}
