# Chrome Proxy Switcher

A lightweight Chrome/Chromium extension for quickly enabling or disabling a custom HTTP proxy. It also lets you choose which hostnames should use the proxy.

# WHY

When you have gluetun or similiar its very nice to be able to specify which sites should be used with VPN

## How it works

- When the proxy is **off**, Chrome connects directly to websites.
- When the proxy is **on**, only hostnames in the allow-list are routed through the proxy; all other traffic connects directly.
- The allow-list supports exact hostnames such as `example.com` and wildcard subdomains such as `*.example.com`.
- Settings are stored locally in Chrome.

Matching traffic is sent to the proxy address and port configured in the popup. The initial address is `192.168.0.126:8888`.

## Installation

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this project directory.

## Usage

1. Click the Proxy Toggle extension icon.
2. Add the hostnames that should use the proxy, then click **Save host list**.
3. Optionally change the proxy address and port at the bottom of the popup, then click **Save proxy settings**.
4. Click **Turn ON** to enable proxy routing or **Turn OFF** to disable it.

The toolbar badge shows `ON` or `OFF`, and the selected hostname list is restored when Chrome starts.

