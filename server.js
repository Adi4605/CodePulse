/**
 * OpenCam Main Desktop Server & Signaling Engine
 */

const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const QRCode = require('qrcode');
const { exec } = require('child_process');
const { getNetworkInterfaces, getPrimaryIP } = require('./network/ip-resolver');
const { runAdbWiredAssistant } = require('./network/adb-bridge');
const virtualCam = require('./core/virtualcam');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 8080;

app.use(express.json());

// Serve Mobile Web App at /mobile
app.use('/mobile', express.static(path.join(__dirname, '../mobile')));

// Serve Desktop Dashboard at /
app.use(express.static(path.join(__dirname, 'public')));

// MJPEG Live Stream Endpoint for Virtual Camera & OBS
app.get('/live/mjpeg', (req, res) => {
  virtualCam.handleMjpegStream(req, res);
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
  const cmd = `powershell -Command "Start-Process netsh -ArgumentList 'advfirewall firewall add rule name=\\"OpenCam Web Server\\" dir=in action=allow protocol=TCP localport=${PORT}' -Verb RunAs"`;
  exec(cmd, (err) => {
    if (err) {
      res.json({ success: false, message: 'Firewall rule prompt declined or failed: ' + err.message });
    } else {
      res.json({ success: true, message: 'Windows Firewall rule for port 8080 created successfully!' });
    }
  });
});

/**
 * WebSocket Server - Handles WebRTC SDP signaling & remote camera controls
 */
let senderSocket = null;
let receiverSocket = null;

wss.on('connection', (ws) => {
  console.log('[WebSocket] New connection established.');

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);

      // Registration handling
      if (data.type === 'register') {
        if (data.role === 'sender') {
          senderSocket = ws;
          console.log('[WebSocket] Mobile Sender connected.');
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

      // JPEG frame fallback broadcasting
      if (data.type === 'frame' && data.data) {
        const base64Data = data.data.replace(/^data:image\/jpeg;base64,/, "");
        const frameBuffer = Buffer.from(base64Data, 'base64');
        virtualCam.broadcastFrame(frameBuffer);
        if (receiverSocket && receiverSocket !== ws) {
          receiverSocket.send(JSON.stringify({ type: 'frame', data: data.data }));
        }
      }

    } catch (e) {
      console.error('[WebSocket] Message processing error:', e);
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

server.listen(PORT, '0.0.0.0', () => {
  const primary = getPrimaryIP();
  console.log(`
=====================================================
  📷 OpenCam - High Definition Phone Webcam Server
=====================================================
  [+] Server running at: http://localhost:${PORT}
  [+] Mobile Web App:    http://${primary.ip}:${PORT}/mobile/
  [+] Connection Mode:   ${primary.mode}
  [+] Virtual Cam MJPEG: http://localhost:${PORT}/live/mjpeg
=====================================================
  📌 If link is not opening on phone, ensure PC and Phone are on the same Wi-Fi
  📌 Or run "Setup USB Wired" button to auto-install ADB & connect via USB!
=====================================================
`);
});
