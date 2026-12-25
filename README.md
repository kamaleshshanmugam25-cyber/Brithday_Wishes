# A Garden for You — Interactive 3D Gift Maker

A cinematic 3D friendship greeting built with **React, Vite, Three.js**, and an optional **Python + Deep Learning (`rembg`)** portrait cutout service. Upload a photo, frame the face, type a name and a personal message, and watch the camera dive into a glowing night garden that spells the name, butterflies dance around, and the flowers rise into the sky to form the portrait.

## Prerequisites

- **Node.js** 18+ and **npm**
- **Python** 3.10+ *(optional, for AI background removal & automatic face framing)*

## Setup

### 1. Install Frontend Dependencies

```powershell
npm install
```

### 2. Install Python AI Dependencies (Optional)

```powershell
pip install -r backend/requirements.txt
```

## How to Run

### Frontend (Required)

```powershell
npm run dev
```

Open the URL shown in the terminal (default: `http://localhost:5173/`).

### AI Portrait Backend (Optional)

In a second terminal, run:

```powershell
npm run ai
```

This starts the FastAPI service at `http://127.0.0.1:8000` for automatic human segmentation (`u2net_human_seg`) and face framing. If the Python server is not running, the app works locally in the browser automatically.

## Build & Lint

```powershell
npm run lint
npm run build
```

## Project Structure

- `src/three/GiftGardenScene.js` — GPU-accelerated Three.js scene (aurora sky, name-spelling flower meadow, butterflies, falling petals, and portrait morph).
- `src/components/GiftMakerPanel.jsx` — Photo upload, face-framing oval preview, name & message inputs, and gift export.
- `src/components/GardenView.jsx` — Main interactive canvas, timed poetic captions, replay, and music controls.
- `src/utils/audioEngine.js` — Procedural Web Audio ambient soundscape.
- `backend/main.py` — Optional FastAPI AI portrait segmentation & face-framing endpoint (`/api/process-portrait`).
