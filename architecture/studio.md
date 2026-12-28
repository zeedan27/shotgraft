# SOP: Local Studio (`src/studio/`)

> **Boundary:** The Studio is a loopback-only page over the existing library. The HTTP contract is owned by `architecture/schemas.md` §6 and the threat model by `findings.md` §7. This file says how the code meets them.

---

## 1. Shared Contracts (Browser-Safe)

Client code may import values from three files only: `src/contracts/shot-spec.ts`, `src/contracts/readme-text.ts`, and `src/studio/contract.ts`. None may reach a `node:` module, directly or through another import. A test walks their import graph.

- `readme-text.ts` owns `canonicalizeShotSpecJson`, `generatePictureMarkdown`, and `escapeXml`. `src/renderer/readme-assets.ts` and `src/security/input-guard.ts` re-export them, so existing imports keep working.
- `src/studio/contract.ts` owns the slot schema and the names of routes, headers, form fields, and limits. Limits the engine also enforces are repeated there, because the engine files import Node modules. A test fails if the two differ.
- A slot is `{ kind: "image", caption? }` or `{ kind: "ansi-text", text, caption? }`. Unknown keys are rejected, so a client cannot send a file path.

---

## 2. Server (`src/studio/server/`)

`startStudioServer({ port, assetsDir })` resolves to `{ url, close }`. It listens on `127.0.0.1` only. Port `0` picks a free port and exists for tests.

**Startup**

- `static-assets.ts` reads `index.html` and every file directly inside `assets/` into memory once. After that, no request reaches the disk, so a crafted URL has no path to escape through.
- Startup fails with `STUDIO_ERROR` if `index.html` or `assets/` is missing or is a link, a file type is unknown, or the token placeholder does not appear exactly once.
- A port in use fails with `STUDIO_ERROR` and names the port. An invalid port fails with `VALIDATION_ERROR`.
- Each run creates a new 32-byte token and writes it into the page's `<meta>` tag.

**Checks on every request, in this order**

| Check  | Rule                                                                                                      | Refusal |
| ------ | --------------------------------------------------------------------------------------------------------- | ------- |
| Host   | Exactly one header, equal to `127.0.0.1:<port>` or `localhost:<port>`. On port 80, browsers omit the port | `403`   |
| Origin | Equal to `http://<Host>`. Required unless the method is `GET`; checked on `GET` when present              | `403`   |
| Token  | Every path under `/api/`, compared in constant time                                                       | `403`   |
| Route  | Exact match on the undecoded path without its query                                                       | `404`   |
| Method | Exact match, with an `Allow` header in the refusal                                                        | `405`   |

Node normally answers a missing Host with a bare `400`. That is turned off (`requireHostHeader: false`) so our check answers it.

**Responses**

- Every response the handler sends carries the headers in `schemas.md` §6, and none carries a CORS header.
- Refusals are logged as `studio_request_refused` with the reason and method. The URL, header values, and token are never logged.
- Any body left unread when the answer is sent is discarded up to 105 MB, then the connection closes. `Expect: 100-continue` requests go through the same checks before the client is told to send anything.
- An unexpected error returns `500` with `RENDER_ERROR` and is logged as `studio_request_failed`.

**Closing:** `close()` stops listening and drops open connections, so a browser tab left open cannot delay it. Calling it twice is safe.

**Known limit:** on Windows, a program listening on every address (`0.0.0.0` or `[::]`) does not block the same port on `127.0.0.1`. The Studio then starts, and the URL it prints works, but `localhost` may reach the other program.
