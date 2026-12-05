/**
 * OpenCam Standalone Virtual Camera Feed Script (Python)
 */

import cv2
import sys

try:
    import pyvirtualcam
except ImportError:
    print("[-] Error: 'pyvirtualcam' package is missing.")
    print("    Install it via: pip install pyvirtualcam opencv-python")
    sys.exit(1)

STREAM_URL = 'http://localhost:8080/live/mjpeg'

print("=====================================================")
print("  📷 OpenCam Standalone System Virtual Camera")
print("=====================================================")
print(f"  [+] Connecting to stream: {STREAM_URL}")

cap = cv2.VideoCapture(STREAM_URL)

if not cap.isOpened():
    print("[-] Error: Cannot connect to OpenCam server.")
    print("    Please start OpenCam server first using 'npm start'.")
    sys.exit(1)

ret, frame = cap.read()
if not ret or frame is None:
    print("[-] Error: No video frames received from OpenCam server yet.")
    sys.exit(1)

h, w, _ = frame.shape
print(f"  [+] Video Stream Resolution: {w}x{h}")
print("  [+] Registering System Virtual Camera Device...")

try:
    with pyvirtualcam.Camera(width=w, height=h, fps=30) as cam:
        print(f"  [🎉 SUCCESS] Virtual Camera created: '{cam.device}'")
        print("  [+] Select this camera in Zoom, Meet, Teams, or Interview portals!")
        print("=====================================================")
        while True:
            ret, frame = cap.read()
            if not ret:
                continue
            frame_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            cam.send(frame_rgb)
            cam.sleep_until_next_frame()
except Exception as e:
    print(f"[-] Virtual Camera Error: {e}")
