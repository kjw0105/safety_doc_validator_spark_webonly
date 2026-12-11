# Safety Doc Validator — Web-only MVP

> 초기 구현 / Early prototype: 브라우저 중심의 PDF 검증 MVP입니다. 확장된 프로젝트는 [Smart Safety Guardian](https://github.com/kjw0105/ai_x)에서 확인할 수 있습니다.

왜 이 버전이 필요한가?
- Spark(무료)에서는 프로젝트에서 Firebase Storage를 '설정'하려면 업그레이드가 필요할 수 있고,
- Cloud Functions는 Blaze 요금제에서 '접근/배포'가 가능한 제품군입니다.
따라서 무료로 끝내려면 **서버 업로드/트리거 없이** 클라이언트에서 PDF/JSON을 처리해야 합니다.

## 구성
- `web/`: Next.js (클라이언트에서 PDF 텍스트 추출 + 규칙 기반 검증)
- Firestore: 검증 결과(리포트 JSON) 로그 저장 (선택)

## 실행
```bash
cd web
npm i
cp .env.local.example .env.local
# Firebase Web App 설정값 채우기
npm run dev
```

## Firestore rules 배포(선택)
```bash
firebase deploy --only firestore:rules
```

## PDF 처리 방식
- 브라우저에서 `pdfjs-dist`로 텍스트 추출
- 텍스트에 JSON이 포함돼 있으면(권장):
```
BEGIN_JSON
{ ... structured json ... }
END_JSON
```
- 아니면 휴리스틱으로 최소 구조화 후 검증
