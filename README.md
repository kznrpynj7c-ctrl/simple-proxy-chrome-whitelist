# Chrome Proxy Whitelister

A lightweight Chrome/Chromium extension for quickly enabling or disabling a custom HTTP proxy. It also lets you choose which hostnames should use the proxy.

## How it works

- When the proxy is **off**, Chrome connects directly to websites.
- When the proxy is **on**, only hostnames in the allow-list are routed through the proxy; all other traffic connects directly.
- The allow-list supports exact hostnames such as `example.com` and wildcard subdomains such as `*.example.com`.
- Settings are stored locally in Chrome.

The extension currently sends matching traffic to `192.168.0.126:8888`.

## Installation

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this project directory.

## Usage

1. Click the Proxy Toggle extension icon.
2. Add the hostnames that should use the proxy, then click **Save host list**.
3. Click **Turn ON** to enable proxy routing or **Turn OFF** to disable it.

The toolbar badge shows `ON` or `OFF`, and the selected hostname list is restored when Chrome starts.

## Changing the proxy address

Edit `PROXY_HOST` and `PROXY_PORT` at the top of `background.js`, then reload the extension from `chrome://extensions`.
