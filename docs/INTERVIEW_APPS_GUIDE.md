# 🎓 Complete Guide: Using OpenCam in Interviews & Any Video Apps

OpenCam turns your phone camera into a universal high-definition webcam that works in **ANY** interview platform, web browser, or video software.

---

## 🌐 Supported Interview Platforms & Apps

OpenCam works with:
- 🟢 **Browser Interview Portals**: HackerRank, HireVue, CoderPad, Turing, Toptal, CodeSignal, Mercer Mettl, TestGorilla.
- 💬 **Video Conferencing Apps**: Google Meet, Zoom, Microsoft Teams, Cisco Webex, Skype, Slack, Discord.
- 🎥 **Broadcasting & Recording**: OBS Studio, Streamlabs, vMix, NDI.

---

## 🛠️ How to Connect OpenCam to Any Interview (2 Methods)

### Method 1: Via OBS Virtual Camera (Recommended - Zero Installation Needed)

1. **Launch OpenCam Server on PC**:
   ```bash
   npm start
   ```
2. **Connect your Phone** via Wi-Fi (Scan QR code) or USB Cable (Click *"Setup USB Wired"*).
3. **Open OBS Studio**:
   - In the **Sources** dock at the bottom, click `+` and choose **Browser**.
   - Set the URL to: `http://localhost:8080/live/mjpeg`.
   - Set **Width** to `1920` and **Height** to `1080`.
4. **Click "Start Virtual Camera"** in the OBS Controls dock.
5. **In Your Interview / Browser (Google Meet, Zoom, HackerRank, etc.)**:
   - Go to Camera Settings in Chrome / Edge / Zoom.
   - Select **"OBS Virtual Camera"** as your Camera Input.
   - 🎉 **Your phone's crystal-clear 4K/1080p camera will now appear in your interview!**

---

### Method 2: Standalone Python Virtual Camera (No OBS Required)

If you have Python installed, OpenCam can create a system webcam device directly using `pyvirtualcam`:

1. Install requirements:
   ```bash
   pip install pyvirtualcam opencv-python
   ```
2. Run the OpenCam Virtual Camera helper:
   ```bash
   python vcam/virtual_camera.py
   ```
3. Open any interview site or video app and select the virtual webcam device!

---

## 💡 Top Tips for Coding & Technical Interviews
- **Keep Phone Charged**: Use USB Wired Mode (*"Setup USB Wired"*) so your phone stays at 100% battery during long 2+ hour interviews.
- **Toggle Torch for Backlight**: If your room lighting is dim, click **⚡ Flashlight** on your PC dashboard to illuminate your face using your phone's LED light!
- **Front vs Back Lens**: Use your phone's **Rear Main Camera** (default) for superior studio DSLR-like clarity.
