/**
 * OpenCam WebRTC Stream Broadcaster & Realtime WebSocket / HTTP POST Broadcaster
 */

class OpenCamSender {
  constructor() {
    this.ws = null;
    this.peerConnection = null;
    this.dataChannel = null;
    this.frameInterval = null;
    this.httpFallbackInterval = null;

    this.serverUrl = this.determineServerUrl();
    this.httpApiUrl = this.determineHttpUrl();
    this.iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' }
    ];

    this.fpsCounter = 0;
    this.lastFpsTime = performance.now();
    this.currentFps = 0;

    this.initUIListeners();
  }

  determineServerUrl() {
    const host = window.location.hostname || 'localhost';
    const port = window.location.port || '8080';
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${host}:${port}`;
  }

  determineHttpUrl() {
    const host = window.location.hostname || 'localhost';
    const port = window.location.port || '8080';
    const protocol = window.location.protocol || 'http:';
    return `${protocol}//${host}:${port}/api/frame`;
  }

  /**
   * Bind DOM controls to Camera engine actions & state
   */
  initUIListeners() {
    document.addEventListener('DOMContentLoaded', () => {
      const torchBtn = document.getElementById('torchBtn');
      const switchCamBtn = document.getElementById('switchCamBtn');
      const micBtn = document.getElementById('micBtn');
      const qualitySelect = document.getElementById('qualitySelect');
      const fpsSelect = document.getElementById('fpsSelect');
      const zoomSlider = document.getElementById('zoomSlider');

      const ipConfigBtn = document.getElementById('ipConfigBtn');
      const ipConfigOverlay = document.getElementById('ipConfigOverlay');
      const connectIpBtn = document.getElementById('connectIpBtn');
      const manualIpInput = document.getElementById('manualIpInput');
      const closeIpBtn = document.getElementById('closeIpBtn');

      if (ipConfigBtn) {
        ipConfigBtn.addEventListener('click', () => {
          ipConfigOverlay.style.display = 'block';
        });
      }

      if (closeIpBtn) {
        closeIpBtn.addEventListener('click', () => {
          ipConfigOverlay.style.display = 'none';
        });
      }

      if (connectIpBtn) {
        connectIpBtn.addEventListener('click', () => {
          const newIp = manualIpInput.value.trim();
          if (newIp) {
            const port = window.location.port || '8080';
            this.serverUrl = `ws://${newIp}:${port}`;
            this.httpApiUrl = `http://${newIp}:${port}/api/frame`;
            ipConfigOverlay.style.display = 'none';
            this.connectWebSocket();
          }
        });
      }

      torchBtn.addEventListener('click', async () => {
        const isOn = await window.MobileCamera.toggleTorch();
        torchBtn.classList.toggle('active', isOn);
        this.sendRemoteStateUpdate();
      });

      switchCamBtn.addEventListener('click', async () => {
        await window.MobileCamera.flipCamera();
        this.renegotiateStream();
      });

      micBtn.addEventListener('click', () => {
        const isEnabled = window.MobileCamera.toggleMic();
        micBtn.classList.toggle('active', isEnabled);
      });

      qualitySelect.addEventListener('change', async (e) => {
        await window.MobileCamera.setResolution(e.target.value);
        this.updateResBadge(e.target.value);
        this.renegotiateStream();
      });

      fpsSelect.addEventListener('change', async (e) => {
        await window.MobileCamera.setFPS(e.target.value);
        this.renegotiateStream();
      });

      zoomSlider.addEventListener('input', (e) => {
        window.MobileCamera.setZoom(e.target.value);
      });

      // Start stream when camera engine is ready
      window.MobileCamera.onStreamReady = (stream) => {
        this.attachStreamToPeer(stream);
      };

      window.MobileCamera.initStream().then(() => {
        this.connectWebSocket();
        this.startRealtimeFrameBroadcaster();
        this.startHttpFallbackBroadcaster();
      });

      this.startFPSMonitor();
    });
  }

  /**
   * Establish WebSocket signaling link to OpenCam Desktop Server
   */
  connectWebSocket() {
    const connBadge = document.getElementById('connBadge');
    const ipOverlay = document.getElementById('ipConfigOverlay');
    console.log('[OpenCamSender] Connecting to signaling server:', this.serverUrl);

    try {
      if (this.ws) {
        this.ws.close();
      }

      this.ws = new WebSocket(this.serverUrl);

      this.ws.onopen = () => {
        console.log('[OpenCamSender] WebSocket connected to PC server.');
        if (connBadge) {
          connBadge.innerText = 'Connected';
          connBadge.className = 'badge badge-success';
        }
        if (ipOverlay) ipOverlay.style.display = 'none';
        this.ws.send(JSON.stringify({ type: 'register', role: 'sender' }));
      };

      this.ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.handleSignalingMessage(msg);
        } catch (e) {
          console.error('[OpenCamSender] Failed to parse message:', e);
        }
      };

      this.ws.onclose = () => {
        console.warn('[OpenCamSender] WebSocket link closed. Retrying in 3s...');
        if (connBadge) {
          connBadge.innerText = 'Reconnecting...';
          connBadge.className = 'badge badge-warning';
        }
        setTimeout(() => this.connectWebSocket(), 3000);
      };

      this.ws.onerror = (err) => {
        console.error('[OpenCamSender] WebSocket error:', err);
        if (connBadge) {
          connBadge.innerText = 'WS Blocked (HTTP active)';
          connBadge.className = 'badge badge-info';
        }
      };
    } catch (e) {
      console.error('[OpenCamSender] WebSocket init failed:', e);
    }
  }

  /**
   * Real-time Canvas Frame Broadcaster over WebSocket
   */
  startRealtimeFrameBroadcaster() {
    const canvas = document.getElementById('fallbackCanvas');
    const video = document.getElementById('cameraPreview');
    const ctx = canvas.getContext('2d');

    if (this.frameInterval) clearInterval(this.frameInterval);

    this.frameInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN && video.videoWidth > 0) {
        const scale = video.videoWidth > 1920 ? 0.5 : 0.75;
        canvas.width = Math.floor(video.videoWidth * scale);
        canvas.height = Math.floor(video.videoHeight * scale);

        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const frameData = canvas.toDataURL('image/jpeg', 0.75);

        this.ws.send(JSON.stringify({
          type: 'frame',
          data: frameData
        }));
      }
    }, 1000 / 30);
  }

  /**
   * HTTP POST Frame Broadcaster Fallback (100% Un-killable - works when WebSockets are blocked!)
   */
  startHttpFallbackBroadcaster() {
    const canvas = document.getElementById('fallbackCanvas');
    const video = document.getElementById('cameraPreview');
    const ctx = canvas.getContext('2d');
    const connBadge = document.getElementById('connBadge');

    if (this.httpFallbackInterval) clearInterval(this.httpFallbackInterval);

    this.httpFallbackInterval = setInterval(() => {
      // Only run HTTP POST if WebSocket is NOT connected!
      if ((!this.ws || this.ws.readyState !== WebSocket.OPEN) && video.videoWidth > 0) {
        const scale = 0.5; // Optimized scale for HTTP POST payload speed
        canvas.width = Math.floor(video.videoWidth * scale);
        canvas.height = Math.floor(video.videoHeight * scale);

        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const frameData = canvas.toDataURL('image/jpeg', 0.65);

        fetch(this.httpApiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: frameData })
        }).then(r => r.json()).then(res => {
          if (res.received && connBadge) {
            connBadge.innerText = 'HTTP Live Stream';
            connBadge.className = 'badge badge-success';
          }
        }).catch(err => {
          console.warn('[OpenCamSender] HTTP POST frame push failed:', err);
        });
      }
    }, 1000 / 25);
  }

  /**
   * Handle incoming WebRTC signaling and remote PC control commands
   */
  async handleSignalingMessage(msg) {
    switch (msg.type) {
      case 'receiver_ready':
        this.createPeerConnection();
        break;

      case 'answer':
        if (this.peerConnection) {
          await this.peerConnection.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        }
        break;

      case 'ice_candidate':
        if (this.peerConnection && msg.candidate) {
          await this.peerConnection.addIceCandidate(new RTCIceCandidate(msg.candidate));
        }
        break;

      case 'remote_command':
        this.handleRemoteCommand(msg.command, msg.value);
        break;
    }
  }

  createPeerConnection() {
    if (this.peerConnection) {
      this.peerConnection.close();
    }

    this.peerConnection = new RTCPeerConnection({ iceServers: this.iceServers });

    if (window.MobileCamera.currentStream) {
      window.MobileCamera.currentStream.getTracks().forEach(track => {
        this.peerConnection.addTrack(track, window.MobileCamera.currentStream);
      });
    }

    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({
          type: 'ice_candidate',
          candidate: event.candidate,
          role: 'sender'
        }));
      }
    };

    this.dataChannel = this.peerConnection.createDataChannel('opencam_control');
    this.dataChannel.onopen = () => {
      this.sendRemoteStateUpdate();
    };

    this.peerConnection.createOffer().then(offer => {
      return this.peerConnection.setLocalDescription(offer);
    }).then(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({
          type: 'offer',
          sdp: this.peerConnection.localDescription,
          role: 'sender'
        }));
      }
    }).catch(err => {
      console.warn('[OpenCamSender] WebRTC offer fallback:', err);
    });
  }

  async renegotiateStream() {
    if (!this.peerConnection) return;
    const senders = this.peerConnection.getSenders();
    const newStream = window.MobileCamera.currentStream;
    if (!newStream) return;

    newStream.getTracks().forEach(track => {
      const existingSender = senders.find(s => s.track && s.track.kind === track.kind);
      if (existingSender) {
        existingSender.replaceTrack(track);
      } else {
        this.peerConnection.addTrack(track, newStream);
      }
    });

    const offer = await this.peerConnection.createOffer();
    await this.peerConnection.setLocalDescription(offer);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'offer',
        sdp: this.peerConnection.localDescription,
        role: 'sender'
      }));
    }
  }

  async handleRemoteCommand(command, value) {
    switch (command) {
      case 'toggle_torch':
        const isOn = await window.MobileCamera.toggleTorch();
        document.getElementById('torchBtn').classList.toggle('active', isOn);
        break;
      case 'flip_camera':
        await window.MobileCamera.flipCamera();
        this.renegotiateStream();
        break;
      case 'set_zoom':
        await window.MobileCamera.setZoom(value);
        document.getElementById('zoomSlider').value = value;
        break;
      case 'set_resolution':
        await window.MobileCamera.setResolution(value);
        document.getElementById('qualitySelect').value = value;
        this.updateResBadge(value);
        this.renegotiateStream();
        break;
    }
  }

  sendRemoteStateUpdate() {
    if (this.dataChannel && this.dataChannel.readyState === 'open') {
      this.dataChannel.send(JSON.stringify({
        type: 'state',
        resolution: window.MobileCamera.selectedResolution,
        fps: this.currentFps,
        torch: window.MobileCamera.isTorchOn
      }));
    }
  }

  updateResBadge(resKey) {
    const badge = document.getElementById('resBadge');
    if (badge) {
      const labels = { '4k': '4K UHD', '1080p': '1080p FHD', '720p': '720p HD', '480p': '480p' };
      badge.innerText = labels[resKey] || resKey;
    }
  }

  startFPSMonitor() {
    const video = document.getElementById('cameraPreview');
    const fpsBadge = document.getElementById('fpsBadge');

    const updateFrame = () => {
      this.fpsCounter++;
      const now = performance.now();
      if (now - this.lastFpsTime >= 1000) {
        this.currentFps = this.fpsCounter;
        if (fpsBadge) fpsBadge.innerText = `${this.currentFps} FPS`;
        this.fpsCounter = 0;
        this.lastFpsTime = now;
      }
      if ('requestVideoFrameCallback' in video) {
        video.requestVideoFrameCallback(updateFrame);
      } else {
        requestAnimationFrame(updateFrame);
      }
    };

    if ('requestVideoFrameCallback' in video) {
      video.requestVideoFrameCallback(updateFrame);
    } else {
      requestAnimationFrame(updateFrame);
    }
  }
}

window.OpenCamSenderApp = new OpenCamSender();
