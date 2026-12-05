# OpenCam - Virtual Camera & Video Conference Setup Guide

OpenCam provides a live stream endpoint at `http://localhost:8080/live/mjpeg` that bridges directly into video conferencing software and broadcasting tools.

---

## 🎥 Integration with OBS Studio (Recommended)

OBS Studio provides the highest control over color, lighting, cropping, and virtual background filters.

### Step-by-Step OBS Setup:
1. Open **OBS Studio**.
2. In the **Sources** dock, click `+` and select **Browser**.
3. Name it `OpenCam Source`.
4. Set the **URL** to: `http://localhost:8080/live/mjpeg`.
5. Set **Width** to `1920` and **Height** to `1080`.
6. Click **OK**.
7. In OBS Studio Controls dock, click **Start Virtual Camera**.
8. Open Zoom / Teams / Meet / Discord and select **OBS Virtual Camera** as your camera input.

---

## 💬 Direct Integration in Zoom / Microsoft Teams / Discord

You can also use Python `pyvirtualcam` or Unity Virtual Camera drivers to expose `OpenCam` directly as a native system webcam device.

### Example Python PyVirtualCam Bridge Script:
```python
import cv2
import pyvirtualcam

cap = cv2.VideoCapture('http://localhost:8080/live/mjpeg')

with pyvirtualcam.Camera(width=1920, height=1080, fps=30) as cam:
    print(f'Virtual camera device created: {cam.device}')
    while True:
        ret, frame = cap.read()
        if not ret:
            continue
        # Convert BGR to RGB
        frame_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        cam.send(frame_rgb)
        cam.sleep_until_next_frame()
```
