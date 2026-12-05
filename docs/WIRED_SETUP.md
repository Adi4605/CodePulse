# OpenCam - USB Wired Mode Setup Guide

Using USB Wired Mode eliminates Wi-Fi jitter, reduces streaming latency to under 20ms, and keeps your mobile phone charged during long video streams.

---

## 🤖 Android USB Wired Setup (via ADB Reverse Port Forwarding)

### Step 1: Enable USB Debugging on Phone
1. Go to **Settings** > **About Phone**.
2. Scroll to **Build Number** and tap it **7 times** until you see *"You are now a developer!"*.
3. Go back to **Settings** > **System** > **Developer Options**.
4. Enable **USB Debugging**.

### Step 2: Connect via USB Cable
1. Plug your Android phone into your PC with a data-capable USB cable.
2. Select **"File Transfer"** or **"MIDI"** if prompted on your phone.

### Step 3: Activate OpenCam USB Reverse Port
- **Method A (GUI)**: Click the **"Setup USB Wired"** button in the top header of the OpenCam Desktop Dashboard.
- **Method B (Terminal)**: Run `npm run adb:setup` from the OpenCam root folder.

### Step 4: Open Mobile App
Open Chrome on your phone and go to: `http://localhost:8080/mobile/`.

---

## 🍏 iOS (iPhone) USB Wired Setup (via USB Personal Hotspot)

### Step 1: Enable Personal Hotspot
1. On your iPhone, go to **Settings** > **Personal Hotspot**.
2. Toggle **"Allow Others to Join"** ON.

### Step 2: Connect iPhone via USB Cable
1. Connect your iPhone to your PC using a Lightning or USB-C cable.
2. If prompted on your iPhone, tap **"Trust This Computer"** and enter your passcode.

### Step 3: Stream over USB Subnet
1. OpenCam Desktop automatically detects the iPhone USB network interface (`172.20.10.x`).
2. Scan the updated QR code on your PC dashboard using your iPhone camera app.
