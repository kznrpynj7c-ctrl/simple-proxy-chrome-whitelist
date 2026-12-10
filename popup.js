const button = document.getElementById("toggle");
const status = document.getElementById("status");
const feedback = document.getElementById("feedback");
const form = document.getElementById("add-form");
const hostnameInput = document.getElementById("hostname");
const addButton = document.getElementById("add");
const hostsList = document.getElementById("proxy-hosts");
const saveButton = document.getElementById("save");
const proxyHostInput = document.getElementById("proxy-host");
const proxyPortInput = document.getElementById("proxy-port");
const saveProxyButton = document.getElementById("save-proxy");

let proxyEnabled = false;
let proxyAllowList = [];
let busy = true;

function updateStatus() {
  status.textContent = proxyEnabled ? "Allow-list routing is ON" : "Proxy is OFF";
  button.textContent = proxyEnabled ? "Turn OFF" : "Turn ON";
  button.className = proxyEnabled ? "on" : "off";
}

function renderProxyHosts() {
  hostsList.replaceChildren();

  for (const hostname of proxyAllowList) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    const removeButton = document.createElement("button");

    name.textContent = hostname;
    removeButton.type = "button";
    removeButton.className = "remove";
    removeButton.textContent = "Remove";
    removeButton.setAttribute("aria-label", `Remove ${hostname}`);
    removeButton.disabled = busy;
    removeButton.addEventListener("click", () => {
      proxyAllowList = proxyAllowList.filter(item => item !== hostname);
      renderProxyHosts();
      feedback.textContent = "Unsaved changes.";
    });

    item.append(name, removeButton);
    hostsList.append(item);
  }

  if (proxyAllowList.length === 0) {
    const emptyMessage = document.createElement("li");
    emptyMessage.textContent = "No hostnames listed.";
    hostsList.append(emptyMessage);
  }
}

function setBusy(value) {
  busy = value;
  button.disabled = value;
  addButton.disabled = value;
  saveButton.disabled = value;
  proxyHostInput.disabled = value;
  proxyPortInput.disabled = value;
  saveProxyButton.disabled = value;
  hostnameInput.disabled = value;
  renderProxyHosts();
}

function sendBackgroundMessage(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, response => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else if (!response?.success) {
        reject(new Error(response?.error || "The background worker did not confirm the change."));
      } else {
        resolve();
      }
    });
  });
}

function normalizeHostname(value) {
  const normalized = value.trim().toLowerCase();
  const hostname = normalized.startsWith("*.") ? normalized.slice(2) : normalized;
  const labels = hostname.split(".");
  const valid = hostname.length > 0 &&
    hostname.length <= 253 &&
    labels.every(label =>
      label.length >= 1 &&
      label.length <= 63 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
    );

  return valid ? normalized : null;
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const hostname = normalizeHostname(hostnameInput.value);

  if (!hostname) {
    feedback.textContent = "Enter a valid hostname, optionally prefixed with *.";
    return;
  }

  if (proxyAllowList.includes(hostname)) {
    feedback.textContent = "That hostname is already listed.";
    return;
  }

  proxyAllowList.push(hostname);
  proxyAllowList.sort();
  hostnameInput.value = "";
  feedback.textContent = "Unsaved changes.";
  renderProxyHosts();
});

button.addEventListener("click", async () => {
  setBusy(true);

  try {
    await sendBackgroundMessage({
      action: "setProxy",
      enabled: !proxyEnabled
    });
    proxyEnabled = !proxyEnabled;
    updateStatus();
    feedback.textContent = "";
  } catch (error) {
    feedback.textContent = `Error: ${error.message}`;
  } finally {
    setBusy(false);
  }
});

saveButton.addEventListener("click", async () => {
  setBusy(true);

  try {
    await sendBackgroundMessage({
      action: "saveProxyAllowList",
      allowList: proxyAllowList
    });
    feedback.textContent = "Host list saved.";
  } catch (error) {
    feedback.textContent = `Error: ${error.message}`;
  } finally {
    setBusy(false);
  }
});

saveProxyButton.addEventListener("click", async () => {
  setBusy(true);

  try {
    await sendBackgroundMessage({
      action: "saveProxyConfig",
      proxyHost: proxyHostInput.value,
      proxyPort: proxyPortInput.value
    });
    feedback.textContent = "Proxy address and port saved.";
  } catch (error) {
    feedback.textContent = `Error: ${error.message}`;
  } finally {
    setBusy(false);
  }
});

async function initialize() {
  try {
    const {
      proxyEnabled: storedProxyEnabled = false,
      proxyAllowList: storedAllowList,
      proxyBypassList: legacyBypassList,
      proxyHost = "192.168.0.126",
      proxyPort = 8888
    } = await chrome.storage.local.get([
      "proxyEnabled",
      "proxyAllowList",
      "proxyBypassList",
      "proxyHost",
      "proxyPort"
    ]);

    let savedAllowList = storedAllowList;
    if (savedAllowList === undefined && legacyBypassList !== undefined) {
      savedAllowList = legacyBypassList;
    }

    if (savedAllowList === undefined) {
      savedAllowList = [];
    }

    if (!Array.isArray(savedAllowList)) {
      throw new TypeError("The saved hostname list is invalid.");
    }

    proxyAllowList = [...new Set(savedAllowList.map(hostname => {
      const normalized = typeof hostname === "string"
        ? normalizeHostname(hostname)
        : null;

      if (!normalized) {
        throw new TypeError(`Invalid saved hostname: ${String(hostname)}`);
      }

      return normalized;
    }))].sort();
    proxyEnabled = storedProxyEnabled;
    proxyHostInput.value = proxyHost;
    proxyPortInput.value = proxyPort;
    updateStatus();
    if (storedAllowList === undefined && legacyBypassList !== undefined) {
      await sendBackgroundMessage({
        action: "saveProxyAllowList",
        allowList: proxyAllowList
      });
    }
    setBusy(false);
  } catch (error) {
    feedback.textContent = `Error loading settings: ${error.message}`;
  }
}

initialize();
