# 🌾 Kisan Alert – Smart Water, Crop & Advisory System

> **AI-powered agriculture platform for Indian farmers** — offering real-time crop disease detection, intelligent irrigation advisory, multilingual voice assistance, and live weather insights.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![React](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Vite-61DAFB?logo=react)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Backend-Node.js%20%2B%20Express-339933?logo=nodedotjs)](https://nodejs.org/)
[![Firebase](https://img.shields.io/badge/Database-Firebase%20Firestore-FFCA28?logo=firebase)](https://firebase.google.com/)
[![Google Gemini](https://img.shields.io/badge/AI-gemini--3.5--flash--lite-4285F4?logo=google)](https://ai.google.dev/)

---

## 📋 Table of Contents
- [About the Project](#-about-the-project)
- [Hackathon Tech Stack](#-hackathon-tech-stack)
- [Key Features](#-key-features)
- [Project Architecture & Structure](#-project-architecture--structure)
- [Quick Start Guide](#-quick-start-guide)
- [API Endpoints](#-api-endpoints)
- [Database Schema (Firestore)](#-database-schema-firestore)
- [AI & Voice Capabilities](#-ai--voice-capabilities)
- [Deployment Guide](#-deployment-guide)
- [License](#-license)

---

## 💡 About the Project

**Kisan Alert** is designed to empower smallholder and rural farmers across India by delivering actionable, data-driven agricultural insights directly in their native language. Powered by **Google Gemini AI**, **Sarvam AI multilingual voice (`saaras:v4`, `sarvam-105b`, `bulbul:v4-flash`)**, and real-time OpenWeather data, Kisan Alert bridges the gap between complex agritech and user-friendly farmer advisory.

---

## 🏆 Hackathon Tech Stack

| Layer | Technology & Tools |
|---|---|
| **Frontend** | React 18, TypeScript, Tailwind CSS v4, Vite, Lucide Icons |
| **Backend** | Node.js, Express.js, TypeScript |
| **Database & Auth** | Firebase Firestore, Firebase Authentication |
| **Storage** | Firebase Storage |
| **Artificial Intelligence** | Google Gemini (`gemini-3.5-flash-lite` multimodal & text) |
| **Geospatial & Maps** | Leaflet.js with Google Maps Terrain, Satellite & Roadmap tiles |
| **Weather & Climate** | OpenWeatherMap API & Evapotranspiration ($ET_0$) calculation |
| **Notifications** | Website-only in-app alerts (Twilio SMS & FCM push disabled for farmer alerts) |
| **Voice & Speech** | Sarvam AI (`saaras:v4` STT, `sarvam-105b` LLM, `bulbul:v4-flash` TTS) + browser `speechSynthesis` fallback |
| **Deployment** | Vercel (Frontend), Firebase Hosting / Render (Backend) |

---

## ✨ Key Features

### 🧑‍🌾 Farmer Dashboard
* **AI Crop Recommendation**: Analyzes soil NPK values, pH level, and moisture to rank top crop choices with tailor-made fertilizer application schedules.
* **Disease Detection**: Upload plant/leaf photos to receive diagnostic reports powered by Gemini Vision, detailing both organic and chemical treatment options.
* **Irrigation Advisory**: Calculates daily crop evapotranspiration ($ET_0$) using live temperature, humidity, and wind speed to recommend precise watering schedules.
* **Live Weather Insights**: Real-time localized weather monitoring and 5-day forecasts.
* **Interactive Farm Mapping**: Leaflet-powered map selector using Google Maps Terrain, Satellite, and Roadmap tiles for pinpointing precise field coordinates.
* **Voice Assistant (Kisan Mitra)**: Hands-free voice query input and speech response playback in English, Telugu, and Hindi.

### 👨‍🔬 Expert Advisory Panel
* Review unresolved farmer queries paired with field soil data and interactive GPS locations.
* Respond to farmers via text or voice recording dictation.
* Monitor resolution metrics and advisory history.

### 🛡️ Admin Control Panel
* Oversee farmer and expert accounts.
* Oversee farmer and expert accounts, review server-side audit logs, and manage role-restricted SMS endpoints (`/api/sms/send`, `/api/sms/bulk`; automated farmer alerts remain website-only).
* Analytics dashboard displaying resolution rates, active users, and system performance.

### 🌐 Multilingual Accessibility
* Complete UI localized in **English**, **తెలుగు (Telugu)**, and **हिन्दी (Hindi)**.
* Language-matched speech-to-text recognition and text-to-speech narration.

---

## 📁 Project Architecture & Structure

```
kisan-alert/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── firebase.ts          # Firebase Admin SDK initialization
│   │   │   └── gemini.ts            # Google Gemini AI client configuration
│   │   ├── controllers/
│   │   │   ├── aiController.ts      # Crop recommendation & disease detection logic
│   │   │   ├── weatherController.ts # OpenWeather & irrigation math engine
│   │   │   └── smsController.ts     # Twilio SMS dispatch & broadcast notifications
│   │   ├── routes/
│   │   │   └── index.ts             # RESTful API route declarations
│   │   └── index.ts                 # Express application entry point
│   ├── .env.example                 # Backend environment variable template
│   ├── package.json
│   └── tsconfig.json
│
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── common/              # Navbar, Sidebar, and Stats UI cards
    │   │   ├── maps/                # Leaflet farm mapping components
    │   │   └── speech/              # Multilingual Voice Assistant (STT/TTS)
    │   ├── context/
    │   │   ├── AuthContext.tsx       # Firebase authentication state manager
    │   │   └── LanguageContext.tsx   # Internationalization (i18n) context
    │   ├── firebase/
    │   │   └── config.ts             # Firebase client SDK initialization
    │   ├── locales/                 # Translation dictionary files (en, te, hi)
    │   ├── pages/                   # Login, Register, Farmer, Expert, and Admin views
    │   ├── App.tsx                  # Core app router & layout wrapper
    │   └── main.tsx                 # React DOM entry point
    ├── .env.example                 # Frontend environment variable template
    ├── package.json
    └── vite.config.ts
```

---

## 🚀 Quick Start Guide

### Prerequisites
- **Node.js**: v18.x or higher (v24+ recommended)
- **npm**: v9.x or higher
- **Git** installed on your local machine

### One-Command Installation & Startup (Windows / macOS / Linux)

```bash
git clone https://github.com/mummanadeviprasad456-dev/kisan-alert.git
cd kisan-alert
npm start
```

What `npm start` (`start.mjs`) does automatically:
1. Verifies Node.js 18+ and installs workspace dependencies if `node_modules` is missing.
2. Bootstraps `backend/.env` and `frontend/.env` from `.env.example` if they do not exist yet.
3. Launches the backend (`http://localhost:5000`) and frontend (`http://localhost:5173`) concurrently.
4. Polls `http://localhost:5000/api/health` and `http://localhost:5173` until both are ready, or reports startup failures clearly.

> 💡 **Demo Mode Available**: If Firebase credentials are not configured, click any demo login button on `/login` (**Farmer**, **Expert**, or **Admin**) to explore the app immediately with local demo data.

### Environment Variables

#### Backend (`backend/.env` — template in `backend/.env.example`)
| Variable | Required | Description |
|---|---|---|
| `PORT` | No (default `5000`) | Express server port |
| `NODE_ENV` | No | `development`, `test`, or `production` |
| `ENABLE_LOCAL_ALERTS` | No | Enables local website-only alert generation (`true` for localhost) |
| `FIREBASE_PROJECT_ID` | For live Auth/DB | Firebase project ID |
| `FIREBASE_CLIENT_EMAIL` | For live Auth/DB | Firebase service account email |
| `FIREBASE_PRIVATE_KEY` | For live Auth/DB | Firebase service account private key (escaped `\n`) |
| `GEMINI_API_KEY` | For Gemini AI | Google Gemini API key (crop rec, disease detection, advisory) |
| `OPENWEATHER_API_KEY` | For live weather | OpenWeatherMap API key |
| `SARVAM_API_KEY` | For Sarvam voice | Sarvam AI API key (STT, chat, TTS) |
| `AGMARKNET_API_KEY` | Optional | data.gov.in Agmarknet key (falls back to labeled `DEMO DATA` if unset) |
| `CRON_SECRET` | Optional | Shared secret for `POST /api/alerts/process` |
| `DISEASE_CONFIDENCE_THRESHOLD` | No (default `85`) | Minimum leaf disease confidence percentage |
| `FRONTEND_URL` | No | Allowed CORS origin (`http://localhost:5173`) |

#### Frontend (`frontend/.env` — template in `frontend/.env.example`)
| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | No (default `/api` / `http://localhost:5000/api`) | Backend API base URL |
| `VITE_FIREBASE_API_KEY` ... `VITE_FIREBASE_APP_ID` | For live Auth | Firebase Web App configuration |
| `VITE_GOOGLE_MAPS_API_KEY` | Optional | Google Maps key if enabled |
| `VITE_VAPID_PUBLIC_KEY` | Optional | Web Push VAPID public key (external push disabled in website-only mode) |

### Firebase Setup Requirements
1. Create a Firebase project and enable **Authentication** (Email/Password) and **Cloud Firestore**.
2. Deploy security rules from `firestore.rules` (enforces per-farmer ownership, admin-only `audit_logs` read, and client write denial on `audit_logs`).
3. Add Web App credentials to `frontend/.env` and Service Account credentials to `backend/.env`.

### Application URLs
- **Frontend App**: `http://localhost:5173`
- **Backend Health Check**: `http://localhost:5000/api/health`

---

## 🧪 Automated Testing, Coverage & Performance

Build both workspaces before running backend scripts:
```bash
npm run build:backend
npm run build:frontend
```

- **Run Complete Regression Suite (one command):**
  ```bash
  npm test
  ```
- **Run Suite with Coverage Report (`c8`):**
  ```bash
  npm run test:coverage
  ```
  - Coverage HTML report location: `backend/coverage/index.html`
- **Run 1,000-Farmer Performance Benchmark (NFR 1):**
  ```bash
  npm run test:perf
  ```
- **Run Farmer End-to-End Integration Test (NFR 3):**
  ```bash
  npm run test:e2e
  ```

---

## 🛠️ Troubleshooting
- **Port `5000` or `5173` already in use:** Stop existing Node/Vite processes on those ports before running `npm start`.
- **Missing `.env` files on clean clone:** `npm start` automatically copies `backend/.env.example` and `frontend/.env.example` to `.env`.
- **401 errors in Demo Mode:** Protected live API endpoints require Firebase Auth; use Demo Mode buttons on `/login` for offline/demo exploration without Firebase credentials.
- **Mandi prices show `DEMO DATA`:** Set `AGMARKNET_API_KEY` in `backend/.env` for live Agmarknet records.

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | System health check endpoint |
| `GET` | `/api/weather?lat={lat}&lon={lon}` | Fetches live weather conditions & 5-day forecast |
| `POST` | `/api/weather/irrigation` | Computes soil water requirement ($ET_0$) |
| `POST` | `/api/ai/crop-recommendation` | Returns AI crop rankings & fertilizer strategy |
| `POST` | `/api/ai/disease-detection` | Analyzes crop image for disease identification |
| `POST` | `/api/ai/advisory` | Gemini AI natural language chat response |
| `POST` | `/api/ai/sarvam/voice-turn` | Sarvam STT → farmer context → LLM → TTS voice assistant turn |
| `GET` / `POST` | `/api/farmer/alerts`, `/api/farmer/alerts/evaluate` | Website-only farmer alert history & evaluation |
| `POST` | `/api/sms/send` | Admin / Agri Officer restricted single-SMS endpoint (farmer alerts remain website-only) |
| `POST` | `/api/sms/bulk` | Admin / Agri Officer restricted bulk-SMS endpoint (farmer alerts remain website-only) |
| `GET` | `/api/admin/audit-logs` | Admin-only server-side security audit log retrieval |

---

## 🗄️ Database Schema (Firestore)

| Collection / Path | Description & Content |
|---|---|
| `users` | User profile records (roles: `farmer`, `agri_officer`/`expert`, `admin`; preferences & metadata) |
| `farms` | Farm field profiles (`{uid}_{farmId}`), GPS coordinates, active crop, sowing date, acreage |
| `users/{uid}/alerts` | Per-farmer website-only alert history (30-day retention, read/unread status, delivery status) |
| `users/{uid}/pest_history` | Historical daily Growing Degree Days (GDD) and pest-risk records |
| `users/{uid}/push_subscriptions` | Stored FCM device metadata (push delivery disabled in website-only mode) |
| `audit_logs` | Server-written security & admin audit trail (admin-only read; all client writes denied in `firestore.rules`) |

---

## 🤖 AI & Voice Capabilities

* **Multimodal Crop Diagnosis**: Powered by Google Gemini Vision with image-quality validation (blur, darkness, non-leaf checks) and an 85% minimum confidence gate before displaying predictions.
* **Smart Advisory Engine**: Contextual LLM assistant that factors in soil test results, weather forecasts, and crop growth stage.
* **Sarvam Multilingual Voice Pipeline**: Captures audio in the browser via `MediaRecorder` and processes turns through `POST /api/ai/sarvam/voice-turn`: **Sarvam STT (`saaras:v4`) → authenticated farmer context (`voiceContextService`) → Sarvam LLM (`sarvam-105b`) → Sarvam TTS (`bulbul:v4-flash`)**, with browser `window.speechSynthesis` used as a fallback when synthesized audio is unavailable.

---

## 🚢 Deployment Guide

### Frontend Deployment (Vercel)
1. Import your GitHub repository (`kisan-alert`) into Vercel.
2. Set the Root Directory to `frontend`.
3. Configure environment variables matching `frontend/.env.example`.
4. Deploy with build command `npm run build` and output directory `dist`.

### Backend Deployment (Render / Railway)
1. Create a Web Service connected to the GitHub repository.
2. Set Root Directory to `backend`.
3. Set Build Command: `npm install && npm run build`
4. Set Start Command: `npm start`
5. Configure environment variables in the service dashboard.

---

## 📄 License

Distributed under the MIT License. See `LICENSE` for details.

---

<p align="center">
  <b>Built for Indian Farmers 🌾 | Kisan Alert Team</b>
</p>
