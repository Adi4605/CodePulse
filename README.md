<div align="center">

  # 📷 OpenCam
  ### Turn any iPhone or Android phone into a high-definition wired/wireless PC webcam.

  [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https.mit-license.org)
  [![Node.js](https://img.shields.io/badge/Node.js-v18%2B-green.svg)](https://nodejs.org)
  [![WebRTC](https://img.shields.io/badge/WebRTC-4K%2F1080p-orange.svg)](https://webrtc.org)
  [![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg)](#)
  [![Build](https://img.shields.io/badge/Status-Active-brightgreen.svg)](#)

  [Features](#-features) • [Quick Start](#-quick-start) • [Wired USB Setup](#-wired-usb-mode) • [OBS & Virtual Cam](#-zoom-teams--obs-integration) • [Architecture](#-architecture)

</div>

---

## ✨ Features

- **🚀 Ultra-Low Latency (<30ms)**: Hardware-accelerated H.264 WebRTC peer-to-peer streaming over local Wi-Fi or USB.
- **📸 Full Camera Quality (Up to 4K 60FPS)**: Harness the full power of your phone's lens (4K UHD 3840x2160, 1080p FHD, 720p HD).
- **🔌 Dual-Mode Connectivity**:
  - **Wireless (Wi-Fi / Hotspot)**: Instant pairing via QR Code.
  - **Wired (USB)**: Plug phone into PC via USB cable. Automated ADB reverse port forwarding for zero Wi-Fi latency & battery charging while streaming.
- **⚡ Zero App Installation Required**: Mobile sender works as a PWA directly in Safari (iOS) and Chrome (Android). No App Store or `.apk` download needed!
- **🎛️ Remote Hardware Controls**: Control phone flashlight (torch), front/rear camera flip, optical/digital zoom, and quality target directly from your PC dashboard.
- **🎥 Virtual Camera Output**: Native stream endpoint (`/live/mjpeg`) compatible with Zoom, Microsoft Teams, Google Meet, Discord, and OBS Studio.
- **☀️ Screen Wake Lock**: Keeps mobile screen active so streams never drop mid-meeting.

---

## ⚡ Quick Start (1 Minute Setup)

### Prerequisites
- [Node.js](https://nodejs.org) (v18 or higher)
- A Mobile Phone (iPhone iOS 14+ or Android 8+) and a PC connected to the same Wi-Fi network (or USB cable).

### 1. Clone & Install
```bash
git clone https://github.com/your-username/OpenCam.git
cd OpenCam
npm run install:all
```

### 2. Launch OpenCam Desktop
```bash
npm start
```

### 3. Pair Your Phone
1. Open the **OpenCam Desktop Dashboard** in your PC browser at `http://localhost:8080`.
2. Open your phone camera app and **Scan the QR Code** shown on the screen.
3. Tap the link to open OpenCam Mobile in Safari or Chrome.
4. **Enjoy your ultra-HD phone webcam!**

---

## 🔌 Wired USB Mode (Ultra-Low Latency & Battery Charging)

Wired mode is recommended for competitive gaming, long video conferences, or environments with congested Wi-Fi networks.

### Android USB Setup (Automatic 1-Click ADB)
1. Enable **Developer Options** on your Android phone (Settings > About Phone > Tap "Build Number" 7 times).
2. Enable **USB Debugging** (Settings > Developer Options > USB Debugging).
3. Connect your Android phone to PC via USB cable.
4. Click **"Setup USB Wired"** in the OpenCam Desktop Dashboard.
5. Open `http://localhost:8080/mobile/` on your phone browser over USB!

*Read the detailed [Wired USB Setup Guide](docs/WIRED_SETUP.md) for iOS Tethering & troubleshooting.*

---

## 📹 Zoom, Teams, & OBS Integration

OpenCam streams an MJPEG Virtual Camera feed at `http://localhost:8080/live/mjpeg`.

### Using in OBS Studio
1. Open **OBS Studio**.
2. Click `+` under **Sources** and select **Browser** or **Media Source**.
3. Set the URL to: `http://localhost:8080/live/mjpeg`.
4. Click **Start Virtual Camera** in OBS to stream to Zoom, Discord, or Teams!

*Read the complete [Virtual Camera Setup Guide](docs/VIRTUAL_CAM_SETUP.md).*

---

## 📐 Architecture

```
   [ Mobile Phone Camera (Safari / Chrome PWA) ]
                      |
        +-------------+-------------+
        |                           |
  [Wi-Fi WebRTC]              [USB Cable / ADB]
        |                           |
        v                           v
  [ OpenCam Desktop Server (Express + WebSockets) ]
                      |
        +-------------+-------------+
        |                           |
  [ Desktop Preview ]       [ Virtual Cam MJPEG Feed ]
        |                           |
  (Controls & Stats)       (Zoom / Teams / OBS Studio)
```

Read the full [Technical Architecture Document](docs/ARCHITECTURE.md).

---

## 📄 License

This project is open-source under the [MIT License](LICENSE).
