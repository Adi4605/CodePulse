/**
 * OpenCam Hardware Camera Engine
 * Manages 4K/1080p MediaDevices constraints, torch, zoom, focus, and screen wake lock.
 */

class MobileCameraEngine {
  constructor() {
    this.videoElement = document.getElementById('cameraPreview');
    this.currentStream = null;
    this.videoTrack = null;
    this.audioTrack = null;
    this.wakeLock = null;

    this.facingMode = 'environment'; // 'environment' (back camera) or 'user' (front camera)
    this.selectedResolution = '1080p';
    this.selectedFPS = 30;
    this.isMicEnabled = true;
    this.isTorchOn = false;
    
    this.resolutions = {
      '4k': { width: { ideal: 3840, min: 2560 }, height: { ideal: 2160, min: 1440 } },
      '1080p': { width: { ideal: 1920, min: 1280 }, height: { ideal: 1080, min: 720 } },
      '720p': { width: { ideal: 1280, min: 960 }, height: { ideal: 720, min: 540 } },
      '480p': { width: { ideal: 854 }, height: { ideal: 480 } }
    };

    this.onStreamReady = null;
  }

  /**
   * Initialize camera stream with user preferences
   */
  async initStream() {
    this.stopCurrentStream();

    const targetRes = this.resolutions[this.selectedResolution] || this.resolutions['1080p'];
    const videoConstraints = {
      facingMode: { ideal: this.facingMode },
      width: targetRes.width,
      height: targetRes.height,
      frameRate: { ideal: parseInt(this.selectedFPS, 10) }
    };

    const audioConstraints = this.isMicEnabled ? {
      echoCancellation: true,
      noiseSuppression: true
    } : false;

    try {
      console.log('[CameraEngine] Requesting media constraints:', { video: videoConstraints, audio: audioConstraints });
      this.currentStream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: audioConstraints
      });

      this.videoElement.srcObject = this.currentStream;
      await this.videoElement.play();

      this.videoTrack = this.currentStream.getVideoTracks()[0];
      if (this.currentStream.getAudioTracks().length > 0) {
        this.audioTrack = this.currentStream.getAudioTracks()[0];
      }

      this.inspectCapabilities();
      await this.requestWakeLock();

      if (typeof this.onStreamReady === 'function') {
        this.onStreamReady(this.currentStream);
      }

      return this.currentStream;
    } catch (err) {
      console.error('[CameraEngine] Failed to acquire camera stream:', err);
      // Fallback to simpler constraints if initial high-res fails
      if (this.selectedResolution === '4k') {
        console.warn('[CameraEngine] 4K constraint rejected, falling back to 1080p');
        this.selectedResolution = '1080p';
        return this.initStream();
      }
      throw err;
    }
  }

  /**
   * Inspect track capabilities for hardware support (Torch, Zoom)
   */
  inspectCapabilities() {
    if (!this.videoTrack) return;
    
    const torchBtn = document.getElementById('torchBtn');
    const zoomSlider = document.getElementById('zoomSlider');
    const maxZoomLabel = document.getElementById('maxZoomLabel');

    if (typeof this.videoTrack.getCapabilities === 'function') {
      const capabilities = this.videoTrack.getCapabilities();

      // Torch support check
      if (capabilities.torch) {
        torchBtn.disabled = false;
      } else {
        torchBtn.disabled = true;
      }

      // Zoom support check
      if (capabilities.zoom) {
        zoomSlider.disabled = false;
        zoomSlider.min = capabilities.zoom.min || 1;
        zoomSlider.max = Math.min(capabilities.zoom.max || 5, 8); // Cap slider to reasonable max
        zoomSlider.step = capabilities.zoom.step || 0.1;
        if (maxZoomLabel) maxZoomLabel.innerText = `${Math.round(zoomSlider.max)}x`;
      } else {
        zoomSlider.disabled = true;
      }
    } else {
      torchBtn.disabled = true;
      zoomSlider.disabled = true;
    }
  }

  /**
   * Toggle Torch / Flashlight hardware
   */
  async toggleTorch() {
    if (!this.videoTrack) return false;
    try {
      this.isTorchOn = !this.isTorchOn;
      await this.videoTrack.applyConstraints({
        advanced: [{ torch: this.isTorchOn }]
      });
      return this.isTorchOn;
    } catch (err) {
      console.warn('[CameraEngine] Torch toggle unsupported or failed:', err);
      this.isTorchOn = false;
      return false;
    }
  }

  /**
   * Set hardware optical/digital zoom level
   */
  async setZoom(zoomLevel) {
    if (!this.videoTrack) return;
    try {
      await this.videoTrack.applyConstraints({
        advanced: [{ zoom: parseFloat(zoomLevel) }]
      });
    } catch (err) {
      console.warn('[CameraEngine] Zoom constraint failed:', err);
    }
  }

  /**
   * Flip between Rear (environment) and Front (user) camera
   */
  async flipCamera() {
    this.facingMode = this.facingMode === 'environment' ? 'user' : 'environment';
    this.isTorchOn = false;
    return this.initStream();
  }

  /**
   * Update resolution target
   */
  async setResolution(resKey) {
    if (this.resolutions[resKey]) {
      this.selectedResolution = resKey;
      return this.initStream();
    }
  }

  /**
   * Update FPS target
   */
  async setFPS(fpsValue) {
    this.selectedFPS = parseInt(fpsValue, 10);
    return this.initStream();
  }

  /**
   * Toggle Microphone Audio track
   */
  toggleMic() {
    if (this.audioTrack) {
      this.audioTrack.enabled = !this.audioTrack.enabled;
      this.isMicEnabled = this.audioTrack.enabled;
      return this.isMicEnabled;
    }
    return false;
  }

  /**
   * Prevent phone screen from sleeping during webcam streaming session
   */
  async requestWakeLock() {
    if ('wakeLock' in navigator) {
      try {
        this.wakeLock = await navigator.wakeLock.request('screen');
        console.log('[CameraEngine] Screen Wake Lock acquired.');
        const statusEl = document.getElementById('wakeLockStatus');
        if (statusEl) statusEl.innerText = '☀️ Screen Awake Active';
      } catch (err) {
        console.warn('[CameraEngine] Wake Lock request failed:', err);
      }
    }
  }

  /**
   * Release current stream resources
   */
  stopCurrentStream() {
    if (this.currentStream) {
      this.currentStream.getTracks().forEach(track => track.stop());
      this.currentStream = null;
      this.videoTrack = null;
      this.audioTrack = null;
    }
  }
}

window.MobileCamera = new MobileCameraEngine();
