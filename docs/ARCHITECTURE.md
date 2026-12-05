# OpenCam Technical Architecture & Protocol Spec

This document details the internal architecture, network signaling, and WebRTC streaming pipeline of OpenCam.

---

## 🏗️ System Overview

OpenCam consists of three core layers:

1. **Mobile Sender (PWA)**: Captures hardware video streams via HTML5 `getUserMedia()`, applies camera hardware controls (Torch, Zoom, FPS, 4K/1080p constraints), and streams raw H.264 video via WebRTC.
2. **Desktop Signaling & HTTP Engine (Node.js/Express)**: Hosts local static files, resolves network IP interfaces, handles WebSocket SDP Offer/Answer signaling, generates pairing QR codes, and manages ADB reverse port forwarding.
3. **Desktop Receiver & Virtual Camera Bridge**: Renders incoming low-latency WebRTC streams, telemetry metrics, and dispatches remote control commands to mobile. Broadcasts MJPEG stream frames to virtual camera subscribers.

---

## 📡 WebSockets Signaling Protocol Specification

Signaling packets are formatted as JSON objects transmitted over `ws://<host>:<port>`.

### 1. Registration
- Mobile Client -> Server: `{"type": "register", "role": "sender"}`
- Desktop Receiver -> Server: `{"type": "register", "role": "receiver"}`

### 2. SDP Offer & Answer
- Sender -> Server -> Receiver: `{"type": "offer", "sdp": {...}, "role": "sender"}`
- Receiver -> Server -> Sender: `{"type": "answer", "sdp": {...}, "role": "receiver"}`

### 3. Remote Control Commands
- Desktop -> Server -> Mobile: `{"type": "remote_command", "command": "toggle_torch" | "flip_camera" | "set_zoom" | "set_resolution", "value": ...}`
