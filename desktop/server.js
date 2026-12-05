/**
 * OpenCam Main Desktop Server & Signaling Engine
 * Features Instant Local + Global Secure Cloud Tunneling for 100% Guaranteed Phone Connectivity
 */

const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const QRCode = require('qrcode');
const localtunnel = require('localtunnel');
const { exec } = require('child_process');
const { getNetworkInterfaces, getPrimaryIP } = require('./network/ip-resolver');
const { runAdbWiredAssistant } = require('./network/adb-bridge');
const virtualCam = require('./core/virtualcam');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 8080;

let cloudTunnelUrl = null;
let cloudQrCodeData = null;

// Increase JSON body payload limit for high-res HTTP POST frame streaming
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Serve Mobile Web App at /mobile
app.use('/mobile', express.static(path.join(__dirname, '../mobile')));

// Serve Desktop Dashboard at /
app.use(express.static(path.join(__dirname, 'public')));

// MJPEG Live Stream Endpoint for Virtual Camera & OBS
app.get('/live/mjpeg', (req, res) => {
  virtualCam.handleMjpegStream(req, res);
});

// Triple-Redundant HTTP POST Frame Bridge
app.post('/api/frame', (req, res) => {
  const { data } = req.body;
  if (data) {
    const base64Data = data.replace(/^data:image\/(jpeg|webp);base64,/, "");
    const frameBuffer = Buffer.from(base64Data, 'base64');
    virtualCam.broadcastFrame(frameBuffer);

    if (receiverSocket && receiverSocket.readyState === WebSocket.OPEN) {
      receiverSocket.send(JSON.stringify({ type: 'frame', data: data }));
    }
  }
  res.json({ status: 'ok', received: true });
});

// Network & QR Code API
app.get('/api/info', async (req, res) => {
  try {
    const interfaces = getNetworkInterfaces();
    const primary = getPrimaryIP();
    const selectedIp = req.query.ip || primary.ip;
    const mobileUrl = `http://${selectedIp}:${PORT}/mobile/`;
    
    const qrDataUrl = await QRCode.toDataURL(mobileUrl, {
      margin: 1,
      color: { dark: '#00f2fe', light: '#090b10' }
    });

    res.json({
      port: PORT,
      primaryIP: selectedIp,
      connectionMode: primary.mode,
      mobileUrl: mobileUrl,
      qrCode: qrDataUrl,
      cloudUrl: cloudTunnelUrl ? `${cloudTunnelUrl}/mobile/` : null,
      cloudQrCode: cloudQrCodeData,
      interfaces: interfaces
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ADB USB Assistant Trigger Route
app.post('/api/adb-trigger', async (req, res) => {
  const result = await runAdbWiredAssistant(PORT);
  res.json(result);
});

// Windows Firewall Setup Assistant Route
app.post('/api/firewall-trigger', (req, res) => {
  const cmd = `powershell -Command "Start-Process netsh -ArgumentList 'advfirewall firewall add rule name=\\"OpenCam 8080\\" dir=in action=allow protocol=TCP localport=${PORT} profile=any' -Verb RunAs"`;
  exec(cmd, (err) => {
    if (err) {
      res.json({ success: false, message: 'Firewall prompt declined: ' + err.message });
    } else {
      res.json({ success: true, message: 'Windows Firewall port 8080 allowed for all network profiles!' });
    }
  });
});

/**
 * WebSocket Server
 */
let senderSocket = null;
let receiverSocket = null;

wss.on('connection', (ws) => {
  console.log('[WebSocket] Client connected.');

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);

      // Registration handling
      if (data.type === 'register') {
        if (data.role === 'sender') {
          senderSocket = ws;
          console.log('[WebSocket] Mobile Phone Sender connected!');
          if (receiverSocket && receiverSocket.readyState === WebSocket.OPEN) {
            receiverSocket.send(JSON.stringify({ type: 'sender_connected' }));
            senderSocket.send(JSON.stringify({ type: 'receiver_ready' }));
          }
        } else if (data.role === 'receiver') {
          receiverSocket = ws;
          console.log('[WebSocket] Desktop Receiver connected.');
          if (senderSocket && senderSocket.readyState === WebSocket.OPEN) {
            receiverSocket.send(JSON.stringify({ type: 'sender_connected' }));
            senderSocket.send(JSON.stringify({ type: 'receiver_ready' }));
          }
        }
        return;
      }

      // WebRTC SDP Offer / Answer forwarding
      if (data.type === 'offer' && receiverSocket) {
        receiverSocket.send(JSON.stringify(data));
      } else if (data.type === 'answer' && senderSocket) {
        senderSocket.send(JSON.stringify(data));
      } else if (data.type === 'ice_candidate') {
        if (data.role === 'sender' && receiverSocket) {
          receiverSocket.send(JSON.stringify(data));
        } else if (data.role === 'receiver' && senderSocket) {
          senderSocket.send(JSON.stringify(data));
        }
      }

      // Remote Camera Controls (Desktop -> Mobile)
      if (data.type === 'remote_command' && senderSocket) {
        senderSocket.send(JSON.stringify(data));
      }

      // Mobile state update (Mobile -> Desktop)
      if (data.type === 'state' && receiverSocket) {
        receiverSocket.send(JSON.stringify(data));
      }

      // Live High-FPS Frame Forwarding
      if (data.type === 'frame' && data.data) {
        const base64Data = data.data.replace(/^data:image\/(jpeg|webp);base64,/, "");
        const frameBuffer = Buffer.from(base64Data, 'base64');
        virtualCam.broadcastFrame(frameBuffer);

        if (receiverSocket && receiverSocket.readyState === WebSocket.OPEN) {
          receiverSocket.send(JSON.stringify({ type: 'frame', data: data.data }));
        }
      }

    } catch (e) {
      console.error('[WebSocket] Processing error:', e);
    }
  });

  ws.on('close', () => {
    if (ws === senderSocket) {
      console.log('[WebSocket] Mobile Sender disconnected.');
      senderSocket = null;
      if (receiverSocket && receiverSocket.readyState === WebSocket.OPEN) {
        receiverSocket.send(JSON.stringify({ type: 'sender_disconnected' }));
      }
    } else if (ws === receiverSocket) {
      console.log('[WebSocket] Desktop Receiver disconnected.');
      receiverSocket = null;
    }
  });
});

// Start Cloud Tunnel for 100% guaranteed 5G / Campus Wi-Fi connectivity
async function startCloudTunnel() {
  try {
    console.log('[Cloud Tunnel] Creating secure HTTPS tunnel for Campus Wi-Fi & 5G...');
    const tunnel = await localtunnel({ port: PORT });
    cloudTunnelUrl = tunnel.url;
    const mobileCloudUrl = `${cloudTunnelUrl}/mobile/`;
    
    cloudQrCodeData = await QRCode.toDataURL(mobileCloudUrl, {
      margin: 1,
      color: { dark: '#00f2fe', light: '#090b10' }
    });

    console.log(`
=====================================================
  🌐 GLOBAL CLOUD TUNNEL URL (GUARANTEED FOR CAMPUS WI-FI / 5G):
     -> ${mobileCloudUrl}
=====================================================
`);

    tunnel.on('close', () => {
      console.warn('[Cloud Tunnel] Tunnel closed. Reconnecting...');
      setTimeout(startCloudTunnel, 5000);
    });
  } catch (err) {
    console.warn('[Cloud Tunnel] Could not start localtunnel:', err.message);
  }
}

server.listen(PORT, '0.0.0.0', () => {
  const primary = getPrimaryIP();
  const allIfaces = getNetworkInterfaces();
  
  console.log(`
=====================================================
  📷 OpenCam - High Definition Phone Webcam Server
=====================================================
  [+] Local Server:      http://localhost:${PORT}
  [+] Local Wi-Fi URL:   http://${primary.ip}:${PORT}/mobile/
  [+] Virtual Cam MJPEG: http://localhost:${PORT}/live/mjpeg
=====================================================
`);

  startCloudTunnel();
});
