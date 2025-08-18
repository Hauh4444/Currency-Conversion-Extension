// Configuration
const CONFIG = {
    STATUS_TIMEOUT: 3000,
    BLOCKED_URL_PREFIXES: [
        "chrome://",
        "chrome-extension://",
        "edge://",
        "about:"
    ]
};

// DOM utility functions
function createElement(tag, attributes = {}) {
    const element = document.createElement(tag);
    Object.assign(element, attributes);
    return element;
}

function createStatusDiv() {
    const statusDiv = createElement("div", {
        id: "status",
        style: `
            margin-top: 10px;
            padding: 5px;
            border-radius: 3px;
            font-size: 12px;
            text-align: center;
            display: none;
        `
    });
    document.body.appendChild(statusDiv);
    return statusDiv;
}

// Chrome API utility functions
async function chromeStorageGet(keys) {
    return new Promise(resolve => {
        chrome.storage.local.get(keys, resolve);
    });
}

async function chromeStorageSet(items) {
    return new Promise(resolve => {
        chrome.storage.local.set(items, resolve);
    });
}

async function getActiveTabs() {
    return new Promise(resolve => {
        chrome.tabs.query({ active: true, currentWindow: true }, resolve);
    });
}

// Status management
class StatusManager {
    constructor(statusDiv) {
        this.statusDiv = statusDiv;
        this.timeoutId = null;
    }

    show(message, isError = false) {
        // Clear any existing timeout
        if (this.timeoutId) {
            clearTimeout(this.timeoutId);
        }

        this.statusDiv.textContent = message;
        this.statusDiv.style.display = "block";
        this.statusDiv.style.backgroundColor = isError ? "#ffebee" : "#e8f5e8";
        this.statusDiv.style.color = isError ? "#c62828" : "#2e7d32";

        this.timeoutId = setTimeout(() => {
            this.hide();
        }, CONFIG.STATUS_TIMEOUT);
    }

    hide() {
        this.statusDiv.style.display = "none";
        if (this.timeoutId) {
            clearTimeout(this.timeoutId);
            this.timeoutId = null;
        }
    }
}

// URL validation
function isBlockedUrl(url) {
    return CONFIG.BLOCKED_URL_PREFIXES.some(prefix => url.startsWith(prefix));
}

// Currency management
class CurrencyManager {
    constructor(currencySelect, statusManager) {
        this.currencySelect = currencySelect;
        this.statusManager = statusManager;
    }

    async loadSavedCurrency() {
        try {
            const result = await chromeStorageGet("toCurrency");
            if (result?.toCurrency) {
                this.currencySelect.value = result.toCurrency;
            }
        } catch (error) {
            console.error("Error loading saved currency:", error);
            this.statusManager.show("Failed to load saved currency", true);
        }
    }

    async changeCurrency(newCurrency) {
        try {
            // Just save to storage - content script will listen for changes
            await chromeStorageSet({ toCurrency: newCurrency });

            const tabs = await getActiveTabs();
            const activeTab = tabs[0];

            if (isBlockedUrl(activeTab.url)) {
                this.statusManager.show("Cannot run on browser internal pages", true);
                return;
            }

            this.statusManager.show("Converting currencies...");

            // Show success after a short delay
            setTimeout(() => {
                this.statusManager.show(`Converted to ${ newCurrency }`);
            }, 800);

        } catch (error) {
            console.error("Error changing currency:", error);
            this.handleCurrencyChangeError(error);
        }
    }

    handleCurrencyChangeError(error) {
        if (error.message.includes("Could not establish connection")) {
            this.statusManager.show("Please refresh the page and try again", true);
        } else {
            this.statusManager.show(`Error: ${ error.message }`, true);
        }
    }

    setupEventListeners() {
        this.currencySelect.addEventListener("change", async (event) => {
            const newCurrency = event.target.value;
            await this.changeCurrency(newCurrency);
        });
    }
}

// Application initialization
class PopupApp {
    constructor() {
        this.currencySelect = null;
        this.statusManager = null;
        this.currencyManager = null;
    }

    initializeDOM() {
        this.currencySelect = document.getElementById("currency-select");
        if (!this.currencySelect) {
            throw new Error("Currency select element not found");
        }

        const statusDiv = createStatusDiv();
        this.statusManager = new StatusManager(statusDiv);
    }

    initializeManagers() {
        this.currencyManager = new CurrencyManager(
            this.currencySelect,
            this.statusManager
        );
    }

    async initialize() {
        try {
            this.initializeDOM();
            this.initializeManagers();

            // Load saved currency preference
            await this.currencyManager.loadSavedCurrency();

            // Setup event listeners
            this.currencyManager.setupEventListeners();

        } catch (error) {
            console.error("Failed to initialize popup:", error);
            if (this.statusManager) {
                this.statusManager.show("Failed to initialize extension", true);
            }
        }
    }
}

// Application entry point
document.addEventListener("DOMContentLoaded", async () => {
    const app = new PopupApp();
    await app.initialize();
});