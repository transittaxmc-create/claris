# Scanner progress checkpoint — 2026-11-29

Additional hardening and UX changes after the initial checkpoint:
- Restricts accepted image MIME types to JPEG, PNG and WebP; scanner UI advertises the same.
- Enforces 1–8 image batch, per-image size limits, base64 validation and request-body size guard before JSON parsing.
- Provider timeout and error/invalid JSON handling retained.
- Review prefill converts passenger count, fare and tolls to numeric values.
- Best-effort existing-client match uses normalized phone first, then exact normalized name; no automatic client creation.
- Supplemental metadata (platform, online-by, distance, duration, reference) is appended to notes and remains reviewable.
- Scanner upload selections can be cleared and result queue reset.
- Spanish translation dictionary includes upload limit/type messaging.
- No tests/build executed from this session. Latest Vercel commit status checks fail due Vercel build-rate-limit page (upgradeToPro=build-rate-limit); this is an infrastructure quota/rate limit, not a confirmed code build result. GitHub workflow run listing returned none for this commit.
- Still required: validate compilation/types via actual CI; byte-signature/image decode validation; rate limiting; automated synthetic tests including dedupe and complementary screenshot grouping; mobile/accessibility/language audits across screens; payment integration sandbox/configuration and confirmation verification.
- Live deploy, live payments, CRM data migrations and production activation remain out of scope until explicit approval.
