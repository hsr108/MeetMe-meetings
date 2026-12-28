# 🤝 MeetMe - Real-time Video Conferencing & Chat Platform

MeetMe is a modern, real-time video conferencing and instant messaging web application. It combines peer-to-peer (P2P) audio/video streaming via **WebRTC** with real-time text chat and meeting orchestration powered by **Socket.io**.

---

## 🏛️ System Architecture

MeetMe follows a hybrid **Client-Server / P2P hybrid architecture** to support high-performance video communication with minimal server overhead.

```mermaid
sequenceDiagram
    autonumber
    actor Alice as Client A (Frontend)
    actor Bob as Client B (Frontend)
    participant Server as Socket.io Server (Backend)
    participant STUN as Google STUN Server

    Note over Alice, Bob: 1. Signaling Setup
    Alice->>Server: join-call (Room ID / Meeting URL)
    Server-->>Alice: user-joined (Bob is in the room)
    Alice->>Server: Create & Send SDP Offer (via 'signal')
    Server->>Bob: Relay SDP Offer (from Alice)

    Note over Bob: 2. Answer Negotiation
    Bob->>Server: Create & Send SDP Answer (via 'signal')
    Server->>Alice: Relay SDP Answer (from Bob)

    Note over Alice, Bob: 3. ICE Negotiation
    Alice->>STUN: Request Public IP & Port (ICE Candidate)
    STUN-->>Alice: Return ICE Candidate
    Alice->>Server: Send ICE Candidate (via 'signal')
    Server->>Bob: Relay Alice's ICE Candidate

    Bob->>STUN: Request Public IP & Port (ICE Candidate)
    STUN-->>Bob: Return ICE Candidate
    Bob->>Server: Send ICE Candidate (via 'signal')
    Server->>Alice: Relay Bob's ICE Candidate

    Note over Alice, Bob: 4. Direct Peer-to-Peer Stream
    Alice->>Bob: Establish Peer-to-Peer Media Channel (WebRTC)
    Note over Alice, Bob: Audio, Video, and Screen Share are sent directly between browsers!
```

### 🛰️ Architectural Components

1. **Signaling Server (Backend)**: Orchestrates meeting creation, socket room memberships, chat persistence, and relays session configuration data (SDP offers, SDP answers, ICE candidates) so clients can negotiate peer connections.
2. **ICE Servers (STUN / TURN)**: STUN lets browsers discover their public address. When a strict NAT blocks a direct route, media falls back to a TURN relay. The backend hands both out at `GET /ice-servers`, with TURN credentials that expire after 12 hours.
3. **P2P Media Channel (WebRTC)**: Once signaling is complete, audio and video flow directly between browsers in a full mesh, never through the backend. Each connection always carries one audio and one video track, so toggling the camera, mic or screen only swaps tracks (`replaceTrack`) and needs no new offer. In a mesh everyone uploads to everyone, so a room is limited to 4 people; others see a "room is full" notice and join automatically when someone leaves. If a connection breaks, the side that made the offer restarts ICE until it is back.
4. **Chat Routing Server (Socket.io)**: Text chat is routed through the central server room to enable real-time messaging, broadcast, and history synchronization.
5. **Shared Room State (Redis, optional)**: With `REDIS_URL` set, several backend instances act as one. Room membership and chat live in Redis, updated atomically with Lua scripts, and the Socket.IO Redis adapter forwards events between instances. If an instance crashes, its members are removed at the next join. Without Redis, rooms live in memory and only one instance may run.

---

## 💻 Frontend App

The frontend is a single-page application built using modern web standards.

### 🛠️ Tech Stack
*   **Framework**: React 19
*   **Build Tool**: Vite
*   **UI Library**: Material-UI (MUI) (`@mui/material`, `@mui/icons-material`)
*   **HTTP Client**: Axios for API requests
*   **Real-time Gateway**: Socket.io Client for signaling and room events
*   **Routing**: React Router DOM for page navigation
*   **Notifications**: React Toastify for user alerts

### 📂 File Structure

```
frontend/src/
├── main.jsx, App.jsx          # bootstrap + route table
├── config/                    # environment (API URL), routes, theme colour
├── api/                       # axios clients: authApi, historyApi
├── contexts/ + hooks/useAuth  # AuthProvider (signup/login/logout/history/verify)
├── components/                # Navbar, RequireAuth (protects /home, /history)
├── utils/sessionPreferences   # sessionStorage hand-off lobby → meeting
├── features/
│   ├── auth/                  # LoginForm, SignupForm, useFormFields
│   ├── join/                  # useMediaPreview (lobby camera/mic), preview + form
│   ├── history/               # HistoryCard, formatDate
│   └── meeting/               # the video call
│       ├── hooks/             # useMeeting (orchestrator), useSignaling, useUserMedia,
│       │                      # useScreenShare, useRemoteVideos, useChat, useWakeLock
│       ├── webrtc/            # peerMesh (all peers), peerConnection (one peer)
│       ├── media/             # stopStream, black/silent placeholder, permission probe
│       ├── signaling/         # Socket.IO event names, room id
│       ├── components/        # VideoGrid, Local/RemoteVideoCard, ChatPanel, ControlBar…
│       └── styles/            # CSS modules per component
├── pages/                     # thin route pages (*Page.jsx)
└── styles/                    # global page CSS
```

---

## ⚙️ Backend API

The backend is built as a REST API and a real-time Socket.io server to coordinate user accounts and chat sessions.

### 🛠️ Tech Stack
*   **Runtime**: Node.js + Express
*   **Database**: MongoDB via Mongoose ORM
*   **Real-time Server**: Socket.io, with Redis for running several instances
*   **Security**: JSON Web Token (JWT) & bcrypt
*   **HTTP State**: Cookie-Parser to manage authentication cookies

### 📂 File Structure

```
backend/
├── app.js                       # entry: validate env → app → socket → MongoDB → listen
├── src/config/env.js            # reads the variables listed in .env.example
├── src/createApp.js             # Express app: CORS, cookies, body limits, routers
├── src/db/                      # connectDatabase (MongoDB), connectRedis
├── src/services/                # meetingHistory, iceServers (STUN/TURN)
├── src/routes/                  # userRoutes (/users/*), authRoutes (/auth/*)
├── src/controllers/             # authController, verifyController, historyController
├── src/middleware/requireAuth.js# cookie JWT → req.user (401 otherwise)
├── src/utils/                   # token (JWT), authCookie, guessLimiter, clientIp
├── src/validators/              # request body validation
├── src/models/                  # User, Meeting, CallSession
├── src/socket/                  # index (Server), registerSocketHandlers, roomStore (memory),
│                                # redisRoomStore, callSessionRecorder, socketAuth, socketValidators
└── test/                        # node:test unit tests (npm test)
```

---

## 🔗 Connection: Frontend ↔️ Backend

The connection between the client app and the server API is established through two channels:

```
┌────────────────────────────────────────┐
│               Frontend                 │
│                                        │
│  (1) HTTP Rest APIs   (2) WebSockets   │
│   (Axios + Cookies)  (Socket.io Client)│
└──────┬──────────────────────────┬──────┘
       │                          │
       ▼                          ▼
┌────────────────────────────────────────┐
│               Backend                  │
└────────────────────────────────────────┘
```

1.  **Stateful HTTP Connections**:
    *   Authentication actions (Sign Up, Login) are sent to `/users/signup` or `/users/login`.
    *   The backend responds by setting an `httpOnly` secure cookie named `token` containing the signed JWT.
    *   Subsequent requests send this cookie automatically using Axios configured with `{ withCredentials: true }`.
2.  **WebSocket / Socket.io Relays**:
    *   When entering a meeting, the frontend opens a Socket connection with the server backend at the base URL.
    *   The socket joins a room keyed by the specific meeting code.
    *   Whoever starts a meeting chooses its password; everyone else must send it to join. Only a hash is kept, together with the room, until the last person leaves.
    *   The room acts as a private signaling broker, relaying RTCSessionDescription (offers/answers) and RTCIceCandidate details between the participants to negotiate a WebRTC connection.

---

## 🛠️ Problems Solved & Enhancements Made

### 1. Networking & Configuration
*   **Port Mismatch Fixed**: Resolved a bug where the backend ran on port `5001` (from `.env`) but the frontend had `3000` hardcoded. Made ports dynamic and correctly aligned at `5001`.
*   **Local Development Cookie Issues**: Cookies configured with `secure: true` and `sameSite: "none"` were silently rejected by browsers on HTTP `localhost`. Made cookie configurations environment-aware (`secure` is disabled locally and enabled in production).

### 2. User Experience & Flows
*   **Meeting IDs And Passwords**: Whoever starts a meeting (`/start`) keeps a random ID or types their own (`abc-123-xyz` format) and chooses a password. The server checks both before anyone enters the call, and a link without a running meeting says so. Guests need no account; a name is optional.
*   **Password Guessing Limits**: After 10 wrong passwords for one account or meeting (or 100 in total) from the same address, further tries are refused until 15 minutes after the first one. New accounts need a password of at least 8 characters. Behind a proxy, set `TRUSTED_PROXY_HOPS` (see `backend/.env.example`).
*   **Microphone Check**: A small bar shows the real microphone level in the lobby and the call. If a camera or microphone cannot be opened, its button turns off and a message says why.
*   **Pre-Meeting Lobby (/join or a meeting link)**: Built a lobby page with clean UI showing a live camera preview and control toggles for camera/microphone before entering the meeting.
*   **Screen Sharing With Voice**: The microphone and the shared screen's sound are mixed into one track, so both reach the others.

### 3. Video Meeting Overhaul & Layout
*   **Responsive Grid**: Rewrote the video viewport layout so that both local user feeds and all remote participants render in a dynamically resizing grid.
*   **Phone Layout**: On phones the tiles share the whole screen, and upright video is shown whole instead of being cropped to a wide tile.
*   **Adaptive Chat Panel**: When the chat sidebar toggles open on the right, the main video area shrinks smoothly to prevent overlaying the participant screens.
*   **Interactive Emoji Support**: Added quick-select buttons and a fully scrollable drawer inside the chat input area to easily send emojis.

### 4. Stability & Bug Fixes
*   **Duplicate Chat Messages**: Fixed a resource leak where multiple Socket.io client connections were initiated on mount. Managed connection tracking using a React `useRef` reference to assure a single active connection, preventing chat feed duplication.
*   **Infinite Media Request Loop**: Added the missing dependency array to the media permission `useEffect` hooks, stopping infinite cycles of `getUserMedia` calls.
*   **Camera Indicator Hardware Release**: Updated media toggling logic to fully stop local tracks (`track.stop()`), remove tracks from active streams, clear video source objects, and detach tracks from active `RTCPeerConnection` WebRTC senders. This ensures the physical camera hardware indicator light turns off instantly when the user toggles their video off.
*   **Express Router Middleware Fix**: Fixed route registration on `/signup` and `/login` where route controllers were incorrectly declared as middleware, leading to double-header responses and crashes.

---

## 🚀 Running the Project Locally

### With Docker (two backend instances)
```bash
docker compose up --build
```
Open [http://localhost:8080](http://localhost:8080). nginx serves the app and balances between two
backends that share Redis and MongoDB. To run without Docker, follow the steps below.

### Hosting
The root `Dockerfile` puts the website and the backend in one container on one address (Render: New >
Web Service, Language `Docker`). Set `MONGO_URI`, `TOKEN_KEY`, `TRUSTED_PROXY_HOPS` and, for TURN,
`CLOUDFLARE_TURN_KEY_ID` and `CLOUDFLARE_TURN_TOKEN`; see `backend/.env.example`. Run one instance only
unless `REDIS_URL` is set.

### 1. Prerequisite Configuration
Create a `.env` file in the `backend/` directory:
```env
PORT=5001
MONGO_URI=mongodb://127.0.0.1:27017/meetme
TOKEN_KEY=your_super_secret_jwt_signature_key_here
```

### 2. Startup Backend Server
```bash
cd backend
npm install
npm run dev
```
The server will boot on [http://localhost:5001](http://localhost:5001).

### 3. Startup Frontend Client
```bash
cd frontend
npm install
npm run dev
```
The Vite development server will spin up on [http://localhost:5173](http://localhost:5173).

### 4. Checks
```bash
cd backend && npm test          # node:test - socket room store/handlers, validators
cd frontend && npm test         # node:test - peer mesh, meeting codes, prefs
cd frontend && npm run lint && npm run build
```
The Redis tests are skipped unless `REDIS_URL` is set. GitHub Actions runs all of these checks
(`.github/workflows/ci.yml`), including the Redis tests.

The backend refuses to start without `MONGO_URI` and `TOKEN_KEY` (see `backend/.env.example`).

### 5. Testing on other devices (phone, second PC)
Browsers only allow camera/microphone on `https://` or `localhost`, so `http://<your-PC-IP>:5173`
loads the pages but cannot use the camera. Serve the dev server over HTTPS:
```bash
cd frontend
npm run cert      # creates certs/ for localhost + this PC's current IPs (needs openssl, e.g. Git Bash)
npm run dev:lan   # https://<your-PC-IP>:5173
```
Re-run `npm run cert` (and restart) whenever the PC's IP changes. Only one dev server may use port 5173.
Open `https://<your-PC-IP>:5173` on the other device and accept the self-signed certificate warning.
In dev, API and Socket.IO calls go through the Vite proxy (`vite.config.js`) to the backend on
`localhost:5001`, so only port 5173 needs to be reachable (allow it in Windows Firewall if prompted).
`certs/` is gitignored; without it the dev server simply runs on plain HTTP.
