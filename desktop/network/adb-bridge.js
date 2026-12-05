/**
 * OpenCam ADB Reverse Port Forwarding Assistant for Android USB Wired Mode
 * Automatically detects or downloads Google Android Platform Tools (adb.exe) if missing.
 */

const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const https = require('https');

const BIN_DIR = path.join(__dirname, '../bin');
const LOCAL_ADB_PATH = path.join(BIN_DIR, 'adb.exe');
const ADB_ZIP_URL = 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip';

function getAdbExecutable() {
  if (fs.existsSync(LOCAL_ADB_PATH)) {
    return `"${LOCAL_ADB_PATH}"`;
  }
  return 'adb';
}

function checkAdbInstalled() {
  return new Promise((resolve) => {
    const adbCmd = getAdbExecutable();
    exec(`${adbCmd} version`, (err, stdout) => {
      if (err) {
        resolve({ available: false, error: 'ADB tool not found' });
      } else {
        resolve({ available: true, version: stdout.split('\n')[0], path: adbCmd });
      }
    });
  });
}

function downloadStandaloneAdb() {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(BIN_DIR)) {
      fs.mkdirSync(BIN_DIR, { recursive: true });
    }

    const zipPath = path.join(BIN_DIR, 'platform-tools.zip');
    console.log('[ADB Installer] Downloading official Google Android Platform Tools...');

    const file = fs.createWriteStream(zipPath);
    https.get(ADB_ZIP_URL, (response) => {
      if (response.statusCode === 302 || response.statusCode === 301) {
        // Handle redirect
        https.get(response.headers.location, (redirectResp) => {
          redirectResp.pipe(file);
          file.on('finish', () => file.close(() => extractAdbZip(zipPath).then(resolve).catch(reject)));
        });
        return;
      }

      response.pipe(file);
      file.on('finish', () => {
        file.close(() => extractAdbZip(zipPath).then(resolve).catch(reject));
      });
    }).on('error', (err) => {
      fs.unlink(zipPath, () => {});
      reject(err);
    });
  });
}

function extractAdbZip(zipPath) {
  return new Promise((resolve, reject) => {
    console.log('[ADB Installer] Extracting ADB binaries via PowerShell...');
    const psCmd = `powershell -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${BIN_DIR}\\temp' -Force; Move-Item -Path '${BIN_DIR}\\temp\\platform-tools\\*' -Destination '${BIN_DIR}' -Force; Remove-Item -Path '${BIN_DIR}\\temp' -Recurse -Force; Remove-Item -Path '${zipPath}' -Force"`;
    
    exec(psCmd, (err) => {
      if (err) {
        reject(err);
      } else {
        console.log('[ADB Installer] ADB Standalone downloaded successfully to:', LOCAL_ADB_PATH);
        resolve(LOCAL_ADB_PATH);
      }
    });
  });
}

function getConnectedAdbDevices() {
  return new Promise((resolve) => {
    const adbCmd = getAdbExecutable();
    exec(`${adbCmd} devices`, (err, stdout) => {
      if (err) {
        resolve([]);
        return;
      }
      const lines = stdout.split('\n');
      const devices = [];
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line && line.includes('device')) {
          const parts = line.split(/\s+/);
          devices.push({ id: parts[0], state: parts[1] });
        }
      }
      resolve(devices);
    });
  });
}

function setupAdbReversePort(port = 8080) {
  return new Promise((resolve) => {
    const adbCmd = getAdbExecutable();
    exec(`${adbCmd} reverse tcp:${port} tcp:${port}`, (err, stdout) => {
      if (err) {
        resolve({ success: false, error: err.message });
      } else {
        resolve({ success: true, message: `Reversed tcp:${port} -> tcp:${port} via USB` });
      }
    });
  });
}

async function runAdbWiredAssistant(port = 8080) {
  console.log('[ADB Assistant] Checking for USB connected Android devices...');
  let adbStatus = await checkAdbInstalled();

  if (!adbStatus.available) {
    console.log('[ADB Assistant] System ADB missing. Attempting auto-download from Google...');
    try {
      await downloadStandaloneAdb();
      adbStatus = await checkAdbInstalled();
    } catch (downloadErr) {
      return {
        status: 'adb_missing',
        message: `Failed to auto-download ADB: ${downloadErr.message}. Please install Android Platform Tools manually or enable Wi-Fi.`
      };
    }
  }

  const devices = await getConnectedAdbDevices();
  if (devices.length === 0) {
    return {
      status: 'no_device',
      message: 'No Android phone detected over USB!\n\nTroubleshooting:\n1. Connect USB cable to PC.\n2. On phone, open Settings -> About Phone -> tap "Build Number" 7 times.\n3. Open Developer Options -> turn ON "USB Debugging".\n4. Select "File Transfer" mode on phone.'
    };
  }

  const reverseRes = await setupAdbReversePort(port);
  if (reverseRes.success) {
    return {
      status: 'connected',
      device: devices[0].id,
      message: `🎉 USB Wired Connection Active!\nDevice: ${devices[0].id}\n\nOpen http://localhost:8080/mobile/ on your phone browser now!`
    };
  } else {
    return {
      status: 'forward_failed',
      error: reverseRes.error,
      message: 'USB port reverse failed. Ensure phone screen is unlocked and allow USB Debugging prompt.'
    };
  }
}

module.exports = {
  checkAdbInstalled,
  downloadStandaloneAdb,
  getConnectedAdbDevices,
  setupAdbReversePort,
  runAdbWiredAssistant
};
