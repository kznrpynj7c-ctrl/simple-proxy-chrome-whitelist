const DEFAULT_PROXY_HOST = "192.168.0.126";
const DEFAULT_PROXY_PORT = 8888;

async function setProxy(enabled) {
  if (enabled) {
    const [proxyAllowList, proxyConfig] = await Promise.all([
      loadProxyAllowList(),
      loadProxyConfig()
    ]);
    await applyProxy(proxyAllowList, proxyConfig);
  } else {
    await chrome.proxy.settings.clear({
      scope: "regular"
    });
  }

  await chrome.storage.local.set({
    proxyEnabled: enabled
  });

  await updateIcon(enabled);
}

async function loadProxyAllowList() {
  const stored = await chrome.storage.local.get([
    "proxyAllowList",
    "proxyBypassList"
  ]);

  if (stored.proxyAllowList !== undefined) {
    return normalizeHostList(stored.proxyAllowList);
  }

  if (stored.proxyBypassList !== undefined) {
    const proxyAllowList = normalizeHostList(stored.proxyBypassList);
    await chrome.storage.local.set({ proxyAllowList });
    await chrome.storage.local.remove("proxyBypassList");
    return proxyAllowList;
  }

  return [];
}

async function loadProxyConfig() {
  const {
    proxyHost = DEFAULT_PROXY_HOST,
    proxyPort = DEFAULT_PROXY_PORT
  } = await chrome.storage.local.get(["proxyHost", "proxyPort"]);
  return normalizeProxyConfig(proxyHost, proxyPort);
}

function normalizeProxyConfig(host, port) {
  if (typeof host !== "string") {
    throw new TypeError("The proxy address must be a hostname or IP address.");
  }

  const normalizedHost = host.trim().toLowerCase();
  const labels = normalizedHost.split(".");
  const isHostname = normalizedHost.length <= 253 &&
    labels.every(label =>
      label.length >= 1 &&
      label.length <= 63 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
    );
  const isIpv6 = /^\[[0-9a-f:]+\]$/i.test(normalizedHost) &&
    new URL(`http://${normalizedHost}`).hostname === normalizedHost;

  if (!isHostname && !isIpv6) {
    throw new TypeError("The proxy address must be a valid hostname or IP address.");
  }

  const numericPort = typeof port === "number" ? port : Number(port);
  if (!Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535) {
    throw new TypeError("The proxy port must be a number from 1 to 65535.");
  }

  return { proxyHost: normalizedHost, proxyPort: numericPort };
}

async function applyProxy(proxyAllowList, proxyConfig) {
  await chrome.proxy.settings.set({
    value: {
      mode: "pac_script",
      pacScript: {
        data: buildPacScript(proxyAllowList, proxyConfig),
        mandatory: true
      }
    },
    scope: "regular"
  });
}

function buildPacScript(proxyAllowList, { proxyHost, proxyPort }) {
  const proxyServer = JSON.stringify(`PROXY ${proxyHost}:${proxyPort}`);
  return `
var proxyHosts = ${JSON.stringify(proxyAllowList)};
function FindProxyForURL(url, host) {
  host = host.toLowerCase();
  for (var i = 0; i < proxyHosts.length; i++) {
    var pattern = proxyHosts[i];
    if (pattern.substring(0, 2) === "*.") {
      if (dnsDomainIs(host, pattern.substring(1))) {
        return ${proxyServer};
      }
    } else if (host === pattern) {
      return ${proxyServer};
    }
  }
  return "DIRECT";
}
`;
}

function normalizeHostList(list) {
  if (!Array.isArray(list)) {
    throw new TypeError("The hostname list must be an array.");
  }

  return [...new Set(list.map(host => {
    if (typeof host !== "string") {
      throw new TypeError("Each entry must be a hostname.");
    }

    const normalized = host.trim().toLowerCase();
    const hostname = normalized.startsWith("*.") ? normalized.slice(2) : normalized;
    const labels = hostname.split(".");
    const valid = hostname.length > 0 &&
      hostname.length <= 253 &&
      labels.every(label =>
        label.length >= 1 &&
        label.length <= 63 &&
        /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
      );

    if (!valid) {
      throw new TypeError(`Invalid hostname: ${host}`);
    }

    return normalized;
  }))];
}

async function updateIcon(enabled) {
  await chrome.action.setBadgeText({
    text: enabled ? "ON" : "OFF"
  });

  await chrome.action.setBadgeBackgroundColor({
    color: enabled ? "#16a34a" : "#dc2626"
  });
}

// Restore state when extension starts
chrome.runtime.onStartup.addListener(async () => {
  const { proxyEnabled = false } =
    await chrome.storage.local.get("proxyEnabled");

  await setProxy(proxyEnabled);
});

// Initialize on installation
chrome.runtime.onInstalled.addListener(async () => {
  const { proxyEnabled = false } =
    await chrome.storage.local.get("proxyEnabled");

  await setProxy(proxyEnabled);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.action === "setProxy") {
    if (typeof message.enabled !== "boolean") {
      sendResponse({ success: false, error: "Proxy state must be on or off." });
      return;
    }

    setProxy(message.enabled)
      .then(() => sendResponse({ success: true }))
      .catch(error => sendResponse({
        success: false,
        error: error instanceof Error ? error.message : String(error)
      }));
    return true;
  }

  if (message?.action === "saveProxyAllowList") {
    let proxyAllowList;
    try {
      proxyAllowList = normalizeHostList(message.allowList);
    } catch (error) {
      sendResponse({
        success: false,
        error: error instanceof Error ? error.message : String(error)
      });
      return;
    }

    (async () => {
      await chrome.storage.local.set({ proxyAllowList });
      await chrome.storage.local.remove("proxyBypassList");
      const { proxyEnabled = false } =
        await chrome.storage.local.get("proxyEnabled");

      if (proxyEnabled) {
        await applyProxy(proxyAllowList, await loadProxyConfig());
      }
    })()
      .then(() => sendResponse({ success: true }))
      .catch(error => sendResponse({
        success: false,
        error: error instanceof Error ? error.message : String(error)
      }));
    return true;
  }

  if (message?.action === "saveProxyConfig") {
    let proxyConfig;
    try {
      proxyConfig = normalizeProxyConfig(message.proxyHost, message.proxyPort);
    } catch (error) {
      sendResponse({
        success: false,
        error: error instanceof Error ? error.message : String(error)
      });
      return;
    }

    (async () => {
      const { proxyEnabled = false } =
        await chrome.storage.local.get("proxyEnabled");

      if (proxyEnabled) {
        await applyProxy(await loadProxyAllowList(), proxyConfig);
      }

      await chrome.storage.local.set(proxyConfig);
    })()
      .then(() => sendResponse({ success: true }))
      .catch(error => sendResponse({
        success: false,
        error: error instanceof Error ? error.message : String(error)
      }));
    return true;
  }
});
