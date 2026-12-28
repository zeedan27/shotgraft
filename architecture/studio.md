# SOP: Local Studio (`src/studio/`)

> **Boundary:** The Studio is a loopback-only page over the existing library. The HTTP contract is owned by `architecture/schemas.md` §6 and the threat model by `findings.md` §7. This file says how the code meets them.

---

## 1. Shared Contracts (Browser-Safe)

Client code may import values from three files only: `src/contracts/shot-spec.ts`, `src/contracts/readme-text.ts`, and `src/studio/contract.ts`. None may reach a `node:` module, directly or through another import. A test walks their import graph.

- `readme-text.ts` owns `canonicalizeShotSpecJson`, `generatePictureMarkdown`, and `escapeXml`. `src/renderer/readme-assets.ts` and `src/security/input-guard.ts` re-export them, so existing imports keep working.
- `src/studio/contract.ts` owns the slot schema and the names of routes, headers, form fields, and limits. Limits the engine also enforces are repeated there, because the engine files import Node modules. A test fails if the two differ.
- A slot is `{ kind: "image", caption? }` or `{ kind: "ansi-text", text, caption? }`. Unknown keys are rejected, so a client cannot send a file path.
