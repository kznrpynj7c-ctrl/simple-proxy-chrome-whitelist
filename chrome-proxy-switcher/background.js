const PROXY_HOST = "192.168.0.126";
const PROXY_PORT = 8888;

async function setProxy(enabled) {
  if (enabled) {
    await applyProxy(await loadProxyAllowList());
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

async function applyProxy(proxyAllowList) {
  await chrome.proxy.settings.set({
    value: {
      mode: "pac_script",
      pacScript: {
        data: buildPacScript(proxyAllowList),
        mandatory: true
      }
    },
    scope: "regular"
  });
}

function buildPacScript(proxyAllowList) {
  return `
var proxyHosts = ${JSON.stringify(proxyAllowList)};
function FindProxyForURL(url, host) {
  host = host.toLowerCase();
  for (var i = 0; i < proxyHosts.length; i++) {
    var pattern = proxyHosts[i];
    if (pattern.substring(0, 2) === "*.") {
      if (dnsDomainIs(host, pattern.substring(1))) {
        return "PROXY ${PROXY_HOST}:${PROXY_PORT}";
      }
    } else if (host === pattern) {
      return "PROXY ${PROXY_HOST}:${PROXY_PORT}";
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
        await applyProxy(proxyAllowList);
      }
    })()
      .then(() => sendResponse({ success: true }))
      .catch(error => sendResponse({
        success: false,
        error: error instanceof Error ? error.message : String(error)
      }));
    return true;
  }
});
