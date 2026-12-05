/**
 * OpenCam Virtual Camera Broadcast Bridge
 * Generates MJPEG stream endpoint for OBS Studio, DirectShow, & Virtual Camera consumers.
 */

class VirtualCamBridge {
  constructor() {
    this.clients = new Set();
    this.latestFrame = null;
  }

  /**
   * Express HTTP route handler for /live/mjpeg
   */
  handleMjpegStream(req, res) {
    res.writeHead(200, {
      'Content-Type': 'multipart/x-mixed-replace; boundary=--opencamframe',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
      'Connection': 'close'
    });

    this.clients.add(res);
    console.log(`[VirtualCamBridge] New MJPEG stream client connected. Total clients: ${this.clients.size}`);

    req.on('close', () => {
      this.clients.delete(res);
      console.log(`[VirtualCamBridge] MJPEG stream client disconnected. Remaining: ${this.clients.size}`);
    });
  }

  /**
   * Push raw JPEG frame to all connected MJPEG virtual camera subscribers
   */
  broadcastFrame(jpegBuffer) {
    if (this.clients.size === 0) return;

    this.latestFrame = jpegBuffer;
    const header = `--opencamframe\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpegBuffer.length}\r\n\r\n`;

    for (const res of this.clients) {
      try {
        res.write(header);
        res.write(jpegBuffer);
        res.write('\r\n');
      } catch (err) {
        console.warn('[VirtualCamBridge] Error writing frame to client:', err);
        this.clients.delete(res);
      }
    }
  }

  getClientCount() {
    return this.clients.size;
  }
}

module.exports = new VirtualCamBridge();
