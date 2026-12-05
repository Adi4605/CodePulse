/**
 * OpenCam Desktop Dashboard Application Logic
 */

class OpenCamDesktop {
  constructor() {
    this.ws = null;
    this.peerConnection = null;
    this.serverInfo = null;
    this.currentMode = 'wifi'; // 'wifi' or 'cloud'

    this.fpsCounter = 0;
    this.lastFpsTime = performance.now();
    this.currentFps = 0;

    this.iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ];

    this.init();
  }

  async init() {
    await this.fetchServerInfo();
    this.initUIListeners();
    this.connectWebSocket();
  }

  async fetchServerInfo(targetIp = null) {
    try {
      const url = targetIp ? `/api/info?ip=${encodeURIComponent(targetIp)}` : '/api/info';
      const res = await fetch(url);
      this.serverInfo = await res.json();

      this.renderConnectionView();

      const interfaceList = document.getElementById('interfaceList');
      const ipSelect = document.getElementById('ipSelect');

      if (ipSelect && this.serverInfo.interfaces) {
        if (!targetIp) {
          ipSelect.innerHTML = '';
          this.serverInfo.interfaces.all.forEach(iface => {
            const opt = document.createElement('option');
            opt.value = iface.address;
            opt.innerText = `${iface.name} (${iface.address})`;
            if (iface.address === this.serverInfo.primaryIP) {
              opt.selected = true;
            }
            ipSelect.appendChild(opt);
          });
        }
      }

      if (interfaceList && this.serverInfo.interfaces) {
        interfaceList.innerHTML = '';
        this.serverInfo.interfaces.all.forEach(iface => {
          const item = document.createElement('div');
          item.className = 'net-item';
          item.innerHTML = `
            <span class="name">${iface.name} ${iface.isUsb ? '(USB Wired)' : ''}</span>
            <span class="ip">${iface.address}</span>
          `;
          interfaceList.appendChild(item);
        });
      }
    } catch (err) {
      console.error('[OpenCamDesktop] Failed to fetch server info:', err);
    }
  }

  renderConnectionView() {
    if (!this.serverInfo) return;

    const qrImage = document.getElementById('qrImage');
    const qrOverlay = document.getElementById('qrOverlay');
    const mobileUrlInput = document.getElementById('mobileUrlInput');
    const ipSelectorBox = document.getElementById('ipSelectorBox');
    const urlBoxLabel = document.getElementById('urlBoxLabel');

    if (this.currentMode === 'cloud') {
      if (ipSelectorBox) ipSelectorBox.style.display = 'none';
      if (urlBoxLabel) urlBoxLabel.innerText = '🌐 Global Cloud HTTPS URL (Campus Wi-Fi / 5G)';

      if (this.serverInfo.cloudUrl && this.serverInfo.cloudQrCode) {
        qrImage.src = this.serverInfo.cloudQrCode;
        mobileUrlInput.value = this.serverInfo.cloudUrl;
        if (qrOverlay) qrOverlay.style.display = 'none';
      } else {
        if (qrOverlay) {
          qrOverlay.innerText = 'Initializing Cloud Link...';
          qrOverlay.style.display = 'flex';
        }
        // Poll for cloud tunnel initialization
        setTimeout(() => this.fetchServerInfo(), 2000);
      }
    } else {
      if (ipSelectorBox) ipSelectorBox.style.display = 'flex';
      if (urlBoxLabel) urlBoxLabel.innerText = 'Mobile App Local Wi-Fi URL';

      if (this.serverInfo.qrCode) {
        qrImage.src = this.serverInfo.qrCode;
        mobileUrlInput.value = this.serverInfo.mobileUrl;
        if (qrOverlay) qrOverlay.style.display = 'none';
      }
    }
  }

  initUIListeners() {
    const copyUrlBtn = document.getElementById('copyUrlBtn');
    const copyVcamBtn = document.getElementById('copyVcamBtn');
    const adbBtn = document.getElementById('adbBtn');
    const firewallBtn = document.getElementById('firewallBtn');
    const ipSelect = document.getElementById('ipSelect');
    const modeWifiBtn = document.getElementById('modeWifiBtn');
    const modeCloudBtn = document.getElementById('modeCloudBtn');

    const pcTorchBtn = document.getElementById('pcTorchBtn');
    const pcFlipBtn = document.getElementById('pcFlipBtn');
    const pcZoomSlider = document.getElementById('pcZoomSlider');
    const pcZoomVal = document.getElementById('pcZoomVal');
    const pcQualitySelect = document.getElementById('pcQualitySelect');

    modeWifiBtn.addEventListener('click', () => {
      this.currentMode = 'wifi';
      modeWifiBtn.classList.add('active');
      modeCloudBtn.classList.remove('active');
      this.renderConnectionView();
    });

    modeCloudBtn.addEventListener('click', () => {
      this.currentMode = 'cloud';
      modeCloudBtn.classList.add('active');
      modeWifiBtn.classList.remove('active');
      this.renderConnectionView();
    });

    ipSelect.addEventListener('change', (e) => {
      this.fetchServerInfo(e.target.value);
    });

    copyUrlBtn.addEventListener('click', () => {
      const url = document.getElementById('mobileUrlInput').value;
      navigator.clipboard.writeText(url);
      alert('Mobile App URL copied to clipboard!');
    });

    copyVcamBtn.addEventListener('click', () => {
      const url = document.getElementById('vcamUrlInput').value;
      navigator.clipboard.writeText(url);
      alert('Virtual Camera Stream URL copied to clipboard!');
    });

    firewallBtn.addEventListener('click', async () => {
      firewallBtn.disabled = true;
      try {
        const res = await fetch('/api/firewall-trigger', { method: 'POST' });
        const data = await res.json();
        alert(data.message);
      } catch (e) {
        alert('Firewall setup error: ' + e.message);
      } finally {
        firewallBtn.disabled = false;
      }
    });

    adbBtn.addEventListener('click', async () => {
      adbBtn.disabled = true;
      adbBtn.innerText = 'Downloading / Checking ADB...';
      try {
        const res = await fetch('/api/adb-trigger', { method: 'POST' });
        const data = await res.json();
        alert(data.message || JSON.stringify(data));
      } catch (e) {
        alert('ADB Error: ' + e.message);
      } finally {
        adbBtn.disabled = false;
        adbBtn.innerHTML = `
          <svg class="btn-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M15 9H9v6h6V9zm-2 4h-2v-2h2v2zm6-4v6c0 1.1-.9 2-2 2h-1v2h-2v-2H10v2H8v-2H7c-1.1 0-2-.9-2-2V9c0-1.1.9-2 2-2h1V5c0-1.1.9-2 2-2h4c1.1 0 2 .9 2 2v2h1c1.1 0 2 .9 2 2zm-4-4h-4v2h4V5z"/></svg>
          <span>Setup USB Wired</span>
        `;
      }
    });

    pcTorchBtn.addEventListener('click', () => {
      this.sendRemoteCommand('toggle_torch');
    });

    pcFlipBtn.addEventListener('click', () => {
      this.sendRemoteCommand('flip_camera');
    });

    pcZoomSlider.addEventListener('input', (e) => {
      const val = e.target.value;
      if (pcZoomVal) pcZoomVal.innerText = `${val}x`;
      this.sendRemoteCommand('set_zoom', val);
    });

    pcQualitySelect.addEventListener('change', (e) => {
      this.sendRemoteCommand('set_resolution', e.target.value);
    });
  }

  connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;
    console.log('[OpenCamDesktop] Connecting WebSocket:', wsUrl);

    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      console.log('[OpenCamDesktop] Signaling connected.');
      this.ws.send(JSON.stringify({ type: 'register', role: 'receiver' }));
    };

    this.ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data);
        this.handleSignalingMessage(msg);
      } catch (e) {
        console.error('[OpenCamDesktop] Parse message error:', e);
      }
    };

    this.ws.onclose = () => {
      console.warn('[OpenCamDesktop] Signaling disconnected. Reconnecting in 3s...');
      this.updateStatus(false, 'Disconnected from Server');
      setTimeout(() => this.connectWebSocket(), 3000);
    };
  }

  async handleSignalingMessage(msg) {
    switch (msg.type) {
      case 'sender_connected':
        console.log('[OpenCamDesktop] Mobile Phone Sender connected!');
        this.updateStatus(true, '🟢 Mobile Connected - Live Streaming');
        this.enableRemoteControls(true);
        break;

      case 'sender_disconnected':
        console.warn('[OpenCamDesktop] Mobile Phone Sender disconnected.');
        this.updateStatus(false, 'Waiting for Mobile Phone...');
        this.showPlaceholder(true);
        this.enableRemoteControls(false);
        break;

      case 'offer':
        await this.handleOffer(msg.sdp);
        break;

      case 'ice_candidate':
        if (this.peerConnection && msg.candidate) {
          await this.peerConnection.addIceCandidate(new RTCIceCandidate(msg.candidate));
        }
        break;

      case 'frame':
        this.renderLiveFrame(msg.data);
        break;

      case 'state':
        this.updateRemoteState(msg);
        break;
    }
  }

  async handleOffer(sdp) {
    if (this.peerConnection) {
      this.peerConnection.close();
    }

    console.log('[OpenCamDesktop] Handling WebRTC Offer...');
    this.peerConnection = new RTCPeerConnection({ iceServers: this.iceServers });

    this.peerConnection.ontrack = (event) => {
      console.log('[OpenCamDesktop] Received WebRTC Track:', event.track.kind);
      const videoEl = document.getElementById('remoteVideo');
      const fallbackImg = document.getElementById('fallbackImg');
      
      fallbackImg.style.display = 'none';
      videoEl.style.display = 'block';

      if (event.streams && event.streams[0]) {
        videoEl.srcObject = event.streams[0];
      } else {
        let stream = new MediaStream();
        stream.addTrack(event.track);
        videoEl.srcObject = stream;
      }

      this.showPlaceholder(false);
      this.updateStatus(true, '🟢 WebRTC 4K/1080p Live Stream');
      this.enableRemoteControls(true);
      this.startMetricsMonitor();
    };

    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({
          type: 'ice_candidate',
          candidate: event.candidate,
          role: 'receiver'
        }));
      }
    };

    await this.peerConnection.setRemoteDescription(new RTCSessionDescription(sdp));
    const answer = await this.peerConnection.createAnswer();
    await this.peerConnection.setLocalDescription(answer);

    this.ws.send(JSON.stringify({
      type: 'answer',
      sdp: this.peerConnection.localDescription,
      role: 'receiver'
    }));
  }

  sendRemoteCommand(command, value = null) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'remote_command',
        command,
        value
      }));
    }
  }

  renderLiveFrame(dataUrl) {
    const fallbackImg = document.getElementById('fallbackImg');
    const videoEl = document.getElementById('remoteVideo');

    if (!videoEl.srcObject || videoEl.paused || videoEl.readyState < 2) {
      videoEl.style.display = 'none';
      fallbackImg.style.display = 'block';
      fallbackImg.src = dataUrl;

      fallbackImg.onload = () => {
        document.getElementById('valRes').innerText = `${fallbackImg.naturalWidth} x ${fallbackImg.naturalHeight}`;
      };

      this.showPlaceholder(false);
      this.updateStatus(true, '🟢 Live HD Frame Stream (30 FPS)');
      document.getElementById('valProtocol').innerText = 'Realtime Cloud / HTTP';
      this.enableRemoteControls(true);

      this.fpsCounter++;
      const now = performance.now();
      if (now - this.lastFpsTime >= 1000) {
        this.currentFps = this.fpsCounter;
        document.getElementById('valFps').innerText = `${this.currentFps} FPS`;
        this.fpsCounter = 0;
        this.lastFpsTime = now;
      }
    }
  }

  updateStatus(isConnected, text) {
    const statusIndicator = document.getElementById('statusIndicator');
    const statusText = document.getElementById('statusText');
    if (statusIndicator) {
      statusIndicator.className = isConnected ? 'status-indicator connected' : 'status-indicator disconnected';
    }
    if (statusText) {
      statusText.innerText = text;
    }
  }

  showPlaceholder(show) {
    const placeholder = document.getElementById('videoPlaceholder');
    if (placeholder) {
      placeholder.style.display = show ? 'flex' : 'none';
    }
  }

  enableRemoteControls(enable) {
    document.getElementById('pcTorchBtn').disabled = !enable;
    document.getElementById('pcFlipBtn').disabled = !enable;
    document.getElementById('pcZoomSlider').disabled = !enable;
    document.getElementById('pcQualitySelect').disabled = !enable;
  }

  updateRemoteState(state) {
    if (state.resolution) {
      document.getElementById('pcQualitySelect').value = state.resolution;
    }
  }

  startMetricsMonitor() {
    const video = document.getElementById('remoteVideo');
    const valRes = document.getElementById('valRes');
    const valFps = document.getElementById('valFps');

    const updateMetrics = () => {
      if (video.videoWidth && video.videoHeight) {
        valRes.innerText = `${video.videoWidth} x ${video.videoHeight}`;
      }

      this.fpsCounter++;
      const now = performance.now();
      if (now - this.lastFpsTime >= 1000) {
        this.currentFps = this.fpsCounter;
        valFps.innerText = `${this.currentFps} FPS`;
        this.fpsCounter = 0;
        this.lastFpsTime = now;
      }

      if (video.srcObject) {
        if ('requestVideoFrameCallback' in video) {
          video.requestVideoFrameCallback(updateMetrics);
        } else {
          requestAnimationFrame(updateMetrics);
        }
      }
    };

    if ('requestVideoFrameCallback' in video) {
      video.requestVideoFrameCallback(updateMetrics);
    } else {
      requestAnimationFrame(updateMetrics);
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.OpenCamApp = new OpenCamDesktop();
});
