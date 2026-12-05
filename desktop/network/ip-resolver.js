/**
 * OpenCam IP Resolver Engine
 * Detects local Wi-Fi, Ethernet, and USB Tethering network interfaces.
 */

const os = require('os');

function getNetworkInterfaces() {
  const interfaces = os.networkInterfaces();
  const addresses = {
    wifi: [],
    usb: [],
    all: []
  };

  for (const name of Object.keys(interfaces)) {
    const lowerName = name.toLowerCase();

    // Skip virtual network adapters that confuse local Wi-Fi connections
    if (
      lowerName.includes('virtualbox') ||
      lowerName.includes('vmware') ||
      lowerName.includes('wsl') ||
      lowerName.includes('vEthernet') ||
      lowerName.includes('hyper-v') ||
      lowerName.includes('zerotier') ||
      lowerName.includes('docker')
    ) {
      continue;
    }

    for (const iface of interfaces[name]) {
      // Skip internal (127.0.0.1) and non-IPv4
      if ('IPv4' !== iface.family || iface.internal) {
        continue;
      }

      const info = {
        name,
        address: iface.address,
        isUsb: isUsbInterface(name, iface.address)
      };

      addresses.all.push(info);

      if (info.isUsb) {
        addresses.usb.push(info);
      } else {
        addresses.wifi.push(info);
      }
    }
  }

  return addresses;
}

function isUsbInterface(name, ip) {
  const lowerName = name.toLowerCase();
  return (
    lowerName.includes('usb') ||
    lowerName.includes('tether') ||
    lowerName.includes('remote') ||
    ip.startsWith('172.20.10.') || // iOS USB Tethering
    ip.startsWith('192.168.42.')   // Android USB Tethering
  );
}

function getPrimaryIP() {
  const ifaces = getNetworkInterfaces();
  // Prefer USB tethering IP if active for wired connection
  if (ifaces.usb.length > 0) {
    return { ip: ifaces.usb[0].address, mode: 'USB Wired Tethering' };
  }
  // Filter for standard local Wi-Fi / LAN IPs (192.168.x.x, 10.x.x.x, 172.16-31.x.x)
  const physicalWifi = ifaces.wifi.find(i => 
    i.address.startsWith('192.168.') || 
    i.address.startsWith('10.') ||
    (i.address.startsWith('172.') && !i.address.startsWith('172.20.10.'))
  );

  if (physicalWifi) {
    return { ip: physicalWifi.address, mode: 'Wi-Fi Wireless' };
  }

  if (ifaces.wifi.length > 0) {
    return { ip: ifaces.wifi[0].address, mode: 'Wi-Fi Wireless' };
  }

  return { ip: '127.0.0.1', mode: 'Localhost' };
}

module.exports = {
  getNetworkInterfaces,
  getPrimaryIP
};
