# CLAUDE.md — Project Context for dk_pai_configurator

## Project Overview
PAI Configurator — a React/Vite app that lets users visually build a workspace (drag-and-drop widget canvas), then deploy it as a Kubernetes manifest to a minikube cluster via ArgoCD GitOps. The Vite dev server doubles as the backend API via a custom plugin.

## Stack
- **Frontend**: React (JSX), Vite dev server
- **Backend**: Vite plugin middleware (vite.config.js) — all API routes live here
- **Persistence**: JSON files in `src/data/`
- **Deployment target**: minikube (single node, RTX 4060 GPU) + ArgoCD

---

## Architecture

### Frontend
- `src/App.jsx` — main app, state management, deploy/destroy flow
- `src/Sidebar.jsx` — draggable widget templates
- `src/Canvas.jsx` — drop zone, widget instances, connections
- `src/TerminalUI.jsx` — deploy log modal (step-based animated log, no shell prompt)
- `src/Login.jsx` — login/signup UI
- `src/ProgressBar.jsx` — step indicator
- `src/App.css` — all styles, glass morphism dark theme using CSS vars

### Backend API (vite.config.js middleware)
| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/workspace` | GET | Load workspace state |
| `/api/workspace` | POST | Save workspace state |
| `/api/auth/login` | POST | Authenticate user |
| `/api/auth/signup` | POST | Register user |
| `/api/deploy` | POST | Assign ports, generate YAML, push to GitHub |
| `/api/destroy` | POST | Delete YAML from GitHub (ArgoCD tears down) |
| `/api/deployment-status` | GET | Poll pod readiness + get live URL |

### Data files (`src/data/`)
- `workspace.json` — `{ availableWidgets, canvasWidgets, connections }`
- `users.json` — `[{ username, password }]` (plaintext, dev only)
- `ports.json` — `{ assignments: { username: { signalingPort, webPort } } }`

### App state (App.jsx)
- `currentUser` — persisted in `sessionStorage` (survives page refresh, cleared on tab close)
- `deployStep` — integer 1–4 driving both ProgressBar and TerminalUI:
  - `1` = idle / initiating
  - `2` = manifest building + pushing to GitHub
  - `3` = waiting for pod (polling)
  - `4` = live (URL shown)
- `deployedUrl` — set when `/api/deployment-status` returns `ready: true`; shown as Live badge in header
- `isDestroying` — boolean, true while `/api/destroy` is in-flight
- `hasChanges` — `lastSavedData !== currentDataString`; controls Save button and resets deployStep to 1 on change
- Polling: every 5s, auto-stops after 5 minutes (safety timeout)
- On login/load: immediately checks `/api/deployment-status` — if already live, sets `deployedUrl` + `deployStep=4`

### Default widget (fresh workspace)
```js
{ id: 'w1', name: 'Omniverse Kit App', inputs: [], outputs: [{ id: 'out1', name: 'App Data', dataType: 'Any' }] }
```
Only shown when `availableWidgets` key is absent from saved JSON. An empty array `[]` means all widgets are on canvas — do NOT fall back to default.

### Widget model
- Dragging from sidebar → canvas **removes** it from sidebar (one instance at a time)
- Removing from canvas → returns it to sidebar
- Canvas widget has extra fields: `instanceId`, `position` (x/y)

---

## Deployment Flow

1. User clicks **Deploy** in the React app
2. `/api/deploy` calls `assignPorts(username)` → reads/writes `src/data/ports.json`
3. Reads `deployment.yaml`, replaces `-dinesh` → `-{username}`, `__SIGNAL_PORT__` → signalingPort, `__WEB_PORT__` → webPort
4. Clones `git@github.com:dineshkrish93/dk-argocd-repo.git` to `/tmp`
5. Writes `source/{username}-deployment.yaml` and pushes
6. ArgoCD watches the repo and applies the manifest to minikube
7. React app polls `/api/deployment-status?username=X` every 5 seconds
8. Status endpoint checks pod phase + gets node IP + auto-assigned NodePort
9. TerminalUI shows the live URL once pod is `Running`

### Destroy Flow
1. User clicks **Destroy** in the header (visible when `deployedUrl` is set)
2. Confirm dialog shown
3. `/api/destroy` clones the ArgoCD repo, deletes `source/{username}-deployment.yaml`, commits + pushes
4. ArgoCD detects file removal and tears down the namespace/deployment/service
5. Frontend resets `deployedUrl=null`, `deployStep=1`

### Git push — "nothing to commit" handling
```js
git diff --cached --quiet || git commit -m "..." && git push
```
Skips commit if file unchanged. Prevents failure when re-deploying identical manifests.

### kubectl — must use `minikube kubectl --`
Plain `kubectl` returns empty output on this machine. All kubectl calls in vite.config.js use `minikube kubectl --`.

---

## deployment.yaml

- Single file: Namespace + Deployment + Service
- `hostNetwork: true` on the **pod spec** — affects BOTH containers (kit-app and web-viewer share host network)
- `nvidia.com/gpu: "1"` on kit-app container only
- `dshm` emptyDir volume (Memory, 4Gi) mounted at `/dev/shm` on kit-app — required for GPU shared memory
- `imagePullPolicy: IfNotPresent` on kit-app, `Always` on web-viewer
- Service is `NodePort` type with **no fixed nodePort** — K8s auto-assigns (avoids conflicts)
- Service `targetPort` uses `__WEB_PORT__` placeholder (substituted per user)

### Template placeholders (substituted in vite.config.js at deploy time)
| Placeholder | Replaced with |
|-------------|--------------|
| `-dinesh` | `-{username}` (resource names, namespace, container names) |
| `__SIGNAL_PORT__` | user's assigned signalingPort (e.g. 49100) |
| `__WEB_PORT__` | user's assigned webPort (e.g. 8080) |
| `__STREAM_PORT__` | user's assigned streamPort (e.g. 47998) |

Image name `dineshkrish93/...` is NOT affected (no hyphen before `dinesh`).

### Naming convention
`<type>-<username>-<name>`, e.g.:
- `namespace-dinesh`
- `deployment-dinesh-omniverse-viewer`
- `container-dinesh-kit-app`, `container-dinesh-web-viewer`
- `service-dinesh-omniverse-viewer`

---

## Multi-user Port Registry

### Problem
`hostNetwork: true` means every container port binds directly on the minikube host. Two pods cannot share the same host port — causes K8s scheduler error: `1 node(s) didn't have free ports for the requested pod ports`.

### Solution (implemented)
Each user is assigned three unique ports stored in `src/data/ports.json`:
- **signalingPort** (49100–49199): Kit WebRTC signaling port, injected via `NVDA_KIT_ARGS`
- **webPort** (8080–8179): nginx listen port for the web-viewer, patched at container start
- **streamPort** (47998–48097): Kit WebRTC media stream port, injected via `NVDA_KIT_ARGS`

```json
{
  "assignments": {
    "dinesh": { "signalingPort": 49100, "webPort": 8080, "streamPort": 47998 },
    "admin":  { "signalingPort": 49101, "webPort": 8081, "streamPort": 47999 }
  }
}
```

Ports are sticky — same user always gets the same ports. `assignPorts()` in vite.config.js handles read/write/allocation.

### How webPort is injected
The web-viewer Docker image (`web-viewer-sample-1.5.2`) has a custom `entrypoint.sh` that:
1. If `SIGNALING_PORT != 49100`: sed-replaces `signalingPort:49100` in the built JS bundle
2. If `WEB_PORT != 80`: sed-replaces the nginx `listen 80` directive in `/etc/nginx/conf.d/default.conf`
3. Starts nginx

The minified JS contains `signalingPort:49100` (no spaces) — confirmed via local build + grep.

---

## Docker Images
| Image | Tag |
|-------|-----|
| Kit App (streaming) | `dineshkrish93/dk-public-repo:kit-app-editor-1-streaming` |
| Web Viewer (nginx) | `dineshkrish93/dk-public-repo:web-viewer-sample-1.5.2` |

### Web Viewer changes (from upstream)
Source repo: `/home/dinesh/dk_working_directory/web-viewer-sample/`
- **Skip selection UI**: `App.tsx` initial state changed to `Forms.Stream` + `useWebUI: false` — opens directly to stream, no "UI Option" / "Next" form
- **Runtime port injection**: `entrypoint.sh` patches signalingPort in JS bundle and nginx listen port at container start using `SIGNALING_PORT` + `WEB_PORT` env vars
- **Dockerfile**: uses `ENTRYPOINT ["/entrypoint.sh"]` instead of `CMD`

### Kit App internals
- Entrypoint: `/app/entrypoint.sh`
- Kit binary: `/app/kit/kit`
- Kit config: `/app/apps/kit_app_editor_1_streaming.kit`
- Streaming extension: `omni.kit.livestream.webrtc-10.1.2` + `omni.kit.livestream.app-10.1.0`
- Extra Kit args injected via `NVDA_KIT_ARGS` env var (appended to CLI)
- WebRTC signaling port override: `NVDA_KIT_ARGS=--/exts/omni.kit.livestream.app/primaryStream/signalPort=<port> --/exts/omni.kit.livestream.app/primaryStream/streamPort=<port>`
- Default signaling port: **49100** (TCP) — per-user via `__SIGNAL_PORT__`
- Default stream port: **47998** (UDP) — per-user via `__STREAM_PORT__` (MUST be unique with hostNetwork)
- Media ports: 49000–49007 UDP, 47995–48012 UDP
- Kit REST API: 8011 TCP, Kit web UI: 8111 TCP

---

## Kubernetes / minikube

### minikube
```bash
minikube start --gpus all --driver=docker
minikube ip  # → 192.168.49.2
```

### GPU — RTX 4060, time-slicing enabled
- MIG is NOT supported on RTX 4060 (data-centre GPUs only)
- Time-slicing configured via `nvidia-device-plugin-config` ConfigMap in `kube-system`:
  ```yaml
  sharing:
    timeSlicing:
      renameByDefault: false
      resources:
        - name: nvidia.com/gpu
          replicas: 2
  ```
- DaemonSet `nvidia-device-plugin-daemonset` patched with `--config-file=/etc/nvidia/config.yaml`
- Node advertises `nvidia.com/gpu: 2`; each pod gets `nvidia.com/gpu: "1"` (time-shared)
- **CRITICAL**: minikube MUST be started with `--gpus all --driver=docker` — without it, Docker doesn't mount NVIDIA libs into minikube container and device plugin fails. If plugin shows "could not load NVML library", must `minikube delete` and recreate with `--gpus all`.
- To verify: `minikube kubectl -- describe node minikube | grep nvidia`

### Accessing deployed apps
- Web viewer: `http://192.168.49.2:<auto-nodeport>` (returned by `/api/deployment-status`)
- Kit signaling: `192.168.49.2:<signalingPort>` (host-bound via hostNetwork)

### ArgoCD
- App name: `my-argocd-app`
- Watches `github.com:dineshkrish93/dk-argocd-repo.git` (`source/` directory)
- Auto-syncs on push (no manual trigger needed)
- Server: `https://192.168.49.2:31874` (NodePort), admin password: `dineshkrish3@`
- ArgoCD URL accessible from host via minikube IP only (not localhost)

---

## UI / Styling Notes
- Dark glass morphism theme with CSS custom properties (`var(--panel-bg)`, `var(--accent-color)`, `var(--border-color)`, `var(--glass-blur)`, `var(--transition)`, `var(--text-primary)`, `var(--text-secondary)`)
- Accent color: indigo/purple (`#6366f1`)
- All panels: `var(--panel-bg)` + `var(--glass-blur)` + `var(--border-color)` border + `16px` border-radius
- Success/live color: `#10b981` (green)
- Error/destroy color: `#ef4444` (red)

### Header layout
- Left: `<h1>PAI Configurator</h1>`
- Center (absolute): `.live-url-group` — shown only when `deployedUrl` is set
  - `.live-url-badge` — green pulsing dot + "App is Live" + "Open ↗" (clickable link)
  - `.destroy-btn` — red-tinted button, triggers destroy flow with confirm dialog
- Right: `.header-actions` — Welcome greeting, Save, Deploy, Log Out

### TerminalUI (deploy log modal)
- Redesigned as a step-based deploy feed — no `$` shell prompt
- Each log line: small dot (done) or CSS spinner (active last line)
- Lines appear one at a time, **600ms apart**, via ref-based queue (`stateRef` + `flushRef`)
  - Step 1: "Initializing deployment sequence..." + "Building workspace components..."
  - Step 2: "Preparing deployment manifest..." + "Pushing to GitHub repository..."
  - Step 3: "Waiting for pod to become ready..."
  - Step 4: "Deployment complete!" → success section with SVG checkmark + URL card
- Success state: SVG circle-checkmark, "Deployed successfully" label, green URL card (full-width clickable)
- "Live" badge appears in modal header on completion
- Font: `JetBrains Mono` / `Fira Code` / `Courier New` fallback

---

## Common Bugs Fixed
- **Sidebar shows widget already on canvas**: `Array.isArray()` check instead of `length > 0`
- **Deploy fails when manifest unchanged**: `git diff --cached --quiet || git commit` skips empty commit
- **deployment-status always returns not ready**: plain `kubectl` returns no output — use `minikube kubectl --`
- **Live badge "dancing" on hover**: `transform: translateY(-1px)` was overriding `translateX(-50%)` centering — removed lift, kept only translateX
- **hostNetwork port 80 conflict (multi-user)**: each user gets unique `webPort` (8080+) — nginx patched at container start via entrypoint.sh
- **Two users can't stream simultaneously**: Kit `streamPort=47998` (UDP) was hardcoded — second user's Kit App can't bind it, disrupts first user's stream too. Fix: add `streamPort` to port registry (47998+) and pass via `NVDA_KIT_ARGS` as `__STREAM_PORT__`
- **Deploy modal stuck at "Waiting for pod to become ready..."**: polling used `setInterval` with no immediate check, and 5-min timeout was too short for large image pulls. Fix: call `checkStatus()` immediately before interval, extend timeout to 15 min
- **Duplicate log lines in TerminalUI (dev mode)**: React 18 StrictMode fires effects twice — 100ms timer ran twice enqueuing lines twice. Fix: `return () => clearTimeout(timer)` cleanup in useEffect
