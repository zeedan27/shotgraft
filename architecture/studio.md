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

**Known limit:** a client that sends `Connection: close` can lose a `413` or `429` answer while it is still uploading, because Node closes the socket with the answer. Browsers keep the connection open and are not affected.

---

## 3. Render Route (`POST /api/render`)

`render-queue.ts` decides who may render, `upload.ts` turns the body into slots and a spec, `render-route.ts` renders and chooses the status, and `server.ts` sends the answer.

**Order of work**

1. The checks in §2 pass, then the queue admits the request or answers `429` with `Retry-After: 1`. Nothing has been read yet.
2. Only an admitted client that sent `Expect: 100-continue` is told to continue.
3. The body is read into memory straight away, even while another render runs. An unread body would hide a disconnect, and reading early shortens the wait. A declared or actual size over 105 MB is refused with `413`.
4. Parsing and rendering happen one request at a time.

**Queue:** two requests may be admitted: one renders while the other uploads or waits. A client that leaves while uploading or waiting frees its place and its uploaded bytes at once, and its render never starts. A render can block the process, so the queue lets pending network events through before it starts the next task; otherwise a disconnect that has already happened would go unseen. A render that has started cannot be stopped, so it keeps its place until it ends.

**Form:** exactly one `spec` and one `slots` text field, and one `image` file per image slot, in slot order. Anything missing, repeated, or unknown is a `VALIDATION_ERROR`. File names are ignored.

**Spec:** `inputs` and `typography.iconPath` are deleted before validation, so their contents never matter. The engine validates the rest, exactly as it does for library callers.

**Routing:** `0` slots use `renderHeroBanner`, `1` uses `renderMockup`, and `2..4` use `composeMockup`. A single slot's caption is not drawn, as in the CLI.

**Errors:** user mistakes keep the engine's code and message. Anything that maps to `500` is logged as `studio_request_failed`, and the client gets a general message. A client that left is neither answered nor logged.

---

## 4. Command (`shotgraft studio`)

`src/cli/studio-command.ts` chooses the port, starts the server, prints the URL, and waits until it is told to stop.

- **Port:** `--port`, then `SHOTGRAFT_STUDIO_PORT`, then `4321`. Only the first one present is read, and an empty variable counts as absent. The value must be digits from `0` to `65535`; anything else is a `VALIDATION_ERROR` that names its source. `0` asks the system for a free port.
- **Output:** the URL goes to stdout once the server is listening. The session token is never printed.
- **`--open`:** starts the system's own opener with the URL as a separate argument, never through a shell. On Windows the opener is named by its full path, because a bare name would run a `rundll32.exe` planted in the current directory. If it fails, the command logs `studio_open_failed` and keeps running, because the URL is already printed. Windows reports only a failure to start the opener, not a missing browser.
- **Stopping:** `SIGINT` (`Ctrl+C`) or `SIGTERM` closes the server and exits with `0`. Each handler runs once, so a second `Ctrl+C` ends the process at once. A render step that is blocking the process delays both until it ends.
- **Lost terminal:** a failed write to stdout or stderr is ignored while the Studio runs. Node otherwise ends the process on the first log line after the reader has gone.

---

## 5. Page Build

- `pnpm run build` runs `tsup`, then Vite. The order matters because `tsup` empties `dist`. Any script that runs `tsup` alone also removes the page.
- Vite builds `src/studio/client/` into `dist/studio/`: `index.html` and a flat `assets/` directory, the only layout the server accepts.
- `assetsInlineLimit` is `0`, because the CSP blocks `data:` files. Source maps stay off, because the server refuses file types it does not know.
- `vite.config.ts` sets `NODE_ENV` to `production`. Otherwise the shell's value could publish React's development build, which is twice the size.
- React is bundled into the page, so it is a development dependency and its licence text ships beside the page. `pnpm audit --prod` therefore does not cover it; see `architecture/maintenance.md` §3.
- One `tsconfig.json` covers server and page, so browser globals such as `document` also type-check in server code, where they do not exist.
- The command looks for the page in `studio/` beside its own compiled file, so it needs a build. Running it from `src/` reports `STUDIO_ERROR`.

---

## 6. Page State (`src/studio/client/state/`)

Plain TypeScript with no React, network, or Node import. `studio-state.ts` owns the state and its reducer, `render-request.ts` turns a state into an upload, and `strip-cells.ts` lists the options for a tab. All three are pure: they never change their input.

**State:** a draft `spec` (a `ShotSpec` without `inputs`), up to four `screens`, whether the user chose headline only, the open tab, and remembered choices. The draft may hold unfinished text such as an empty title. `toRenderRequest` cleans it up, so typing is never undone by a rule.

**Modes:** `empty` (no screens, headline only not chosen), `headline` (no screens, headline only chosen), and `screens`.

**Screens and layout**

- The first screen opens the Frame tab. Coming from headline only, it also undoes the layout and size changes that choosing headline only made, unless the user has since chosen that setting.
- Choosing headline only changes `single` to `hero-banner` and `readme-preview` to `readme-hero`, remembers which of the two it changed, and opens the Headline tab.
- Going from one screen to two or more changes `single` or `hero-banner` to `side-by-side`. Going back to one changes any layout to `single`, and a later second screen brings back the last layout for several screens.
- Removing the last screen returns to `empty` and keeps the settings. A fifth screen is ignored; the caller reports it.
- An opened spec keeps its layout and size, even a layout that hides screens or a spec without screens, until the user changes them.

**Choices that must survive switching away and back**

| Choice         | Rule                                                                                                                                                                                                                                                                                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS frame    | Changing the theme switches `macos-dark` and `macos-light`. Choosing the current theme again changes nothing, and no other frame changes                                                                                                                                                                                                                                          |
| Browser frame  | One cell. It uses the name from the opened spec, otherwise `browser-arc`                                                                                                                                                                                                                                                                                                          |
| Custom canvas  | Width and height are removed for other sizes, because the schema also checks them there. They return with Custom. The first time, Custom starts from the named size in use. If the size does not fit at 2x, choosing Custom lowers the output to 1x. The engine ignores a width or height beside a named size, so the request leaves them out, and changing 1x or 2x removes them |
| Colours        | Kept per background. Colours chosen for a custom gradient would otherwise replace the ones `auto-mesh` takes from the image                                                                                                                                                                                                                                                       |
| Tilt from spec | The engine prefers `quad` over the preset, so choosing a preset removes `quad`. "From spec" restores the opened values                                                                                                                                                                                                                                                            |

**Request**

- `toRenderRequest` returns `null` in `empty`. Otherwise it returns the spec, the slots, and the image files in slot order.
- Empty headline fields, `iconPath`, and `inputs` are left out. An empty before or after label becomes `Before` or `After`, as in the engine. An empty window title or address is sent, because the engine draws its own text when it is missing. A cleared address therefore gives an empty address bar, even when there is a window title.
- Captions are sent only with two or more screens, and only when they have text.

**Cells**

- Every cell carries the state to select and the request to draw it. A cell is chosen when it matches the draft.
- Cells render at 1x. Frame, Background, and Shadow cells are also flat. Frame cells crop to the top-left corner and shadow cells to the bottom-right corner; the others show the whole image.
- A tab with a disabled reason has no cells. All tabs are disabled in `empty`; Frame, Tilt, and Shadow are disabled in `headline`. Headline has no cells until there is text.
- With two or more screens, `single` and `hero-banner` are unavailable. With fewer, the other three layouts are.
- When every screen is terminal text, only the two terminal frames are available, because the engine draws `terminal-ghostty` in place of any other. That cell is then the chosen one, and the draft keeps its frame for a later screenshot.
- For a `hero-banner` without screens, `bottom` is unavailable and `top` stands for both, because the engine draws them alike.
