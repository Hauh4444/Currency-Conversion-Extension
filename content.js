// Configuration
const CONFIG = {
    API_KEY: "bee040aa4d8e3d2623f6bb55",
    API_URL: "https://v6.exchangerate-api.com/v6",
    CLEANUP_DELAY: 100
};

// Currency pattern definitions
const CURRENCY_PATTERNS = {
    symbols: { "R$": "BRL", "€": "EUR", "£": "GBP", "¥": "JPY", "$": "USD", "₹": "INR", "₽": "RUB", "₩": "KRW" },
    codes: { "CAD": "CAD", "AUD": "AUD", "CHF": "CHF", "SEK": "SEK" }
};

const CURRENCY_SYMBOLS = {
    "USD": "$", "EUR": "€", "GBP": "£", "JPY": "¥", "CAD": "CAD$", "AUD": "AUD$",
    "CHF": "CHF", "SEK": "SEK", "INR": "₹", "BRL": "R$", "RUB": "₽", "KRW": "₩"
};

// Global state
let exchangeRates = {};
let toCurrency = "USD";

// Utility functions
function escapeRegex(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseAmount(amountString) {
    return parseFloat(amountString.replace(/,/g, ""));
}

function formatAmount(amount) {
    return amount.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function isReactControlled(node) {
    let element = node.parentElement;
    while (element && element !== document.body) {
        if (element.hasAttribute("data-reactroot") ||
            Object.keys(element.dataset || {}).some(k => k.startsWith("react"))) {
            return true;
        }
        element = element.parentElement;
    }
    return false;
}

function shouldSkipNode(node) {
    if (!node.nodeValue?.trim()) return true;
    if (node.parentElement?.classList?.contains("currency-conversion")) return true;
    return !!node.parentElement?.classList?.contains("currency-converted");
}

// Currency conversion functions
function convertCurrency(amount, fromCurrency) {
    const rate = exchangeRates[fromCurrency];
    if (!rate || fromCurrency === toCurrency) return null;
    return formatAmount(amount / rate);
}

function formatConvertedAmount(amount, targetCurrency) {
    const symbol = CURRENCY_SYMBOLS[targetCurrency] || targetCurrency;

    switch (targetCurrency) {
        case "SEK":
        case "CHF":
            return `${ amount } ${ symbol }`;
        case "CAD":
        case "AUD":
            return `${ symbol }${ amount }`;
        case "BRL":
            return `R$${ amount }`;
        case "RUB":
        case "KRW":
            return `${ symbol }${ amount }`;
        default:
            return `${ symbol }${ amount }`;
    }
}

// Pattern detection functions
function createSymbolRegex(symbol) {
    const escaped = escapeRegex(symbol);
    return {
        before: new RegExp(`${ escaped }[\\s\\u00A0]?[0-9,]+(?:\\.[0-9]{1,2})?`, "g"),
        after: new RegExp(`[0-9,]+(?:\\.[0-9]{1,2})?[\\s\\u00A0]?${ escaped }`, "g")
    };
}

function createCodeRegex(code) {
    return new RegExp(`(?:^|\\s)${ code }(?:\\s|$)`, "g");
}

function hasSymbolPattern(text, symbol, code) {
    if (code === toCurrency) return false;

    const regex = createSymbolRegex(symbol);
    return regex.before.test(text) || regex.after.test(text);
}

function hasCodePattern(text, code, currency) {
    if (currency === toCurrency) return false;

    const regex = createCodeRegex(code);
    return regex.test(text);
}

function detectCurrencyInText(text) {
    // Check symbol patterns first
    for (const [symbol, code] of Object.entries(CURRENCY_PATTERNS.symbols)) {
        if (hasSymbolPattern(text, symbol, code)) {
            return true;
        }
    }

    // Check code patterns
    for (const [code, currency] of Object.entries(CURRENCY_PATTERNS.codes)) {
        if (hasCodePattern(text, code, currency)) {
            return true;
        }
    }

    return false;
}

// Text processing functions
function processSymbolPatterns(text) {
    let processedText = text;
    let hasChanges = false;

    for (const [symbol, code] of Object.entries(CURRENCY_PATTERNS.symbols)) {
        if (code === toCurrency) continue;

        const escaped = escapeRegex(symbol);

        // Symbol before amount (€100, $50)
        const regexBefore = new RegExp(`(${ escaped })[\\s\\u00A0]?([0-9,]+(?:\\.[0-9]{1,2})?)`, "g");
        processedText = processedText.replace(regexBefore, (match, sym, amount) => {
            const numAmount = parseAmount(amount);
            const convertedAmount = convertCurrency(numAmount, code);
            if (convertedAmount) {
                hasChanges = true;
                return formatConvertedAmount(convertedAmount, toCurrency);
            }
            return match;
        });

        // Symbol after amount (100€, 50$)
        const regexAfter = new RegExp(`([0-9,]+(?:\\.[0-9]{1,2})?)[\\s\\u00A0]?(${ escaped })`, "g");
        processedText = processedText.replace(regexAfter, (match, amount, _) => {
            const numAmount = parseAmount(amount);
            const convertedAmount = convertCurrency(numAmount, code);
            if (convertedAmount) {
                hasChanges = true;
                return formatConvertedAmount(convertedAmount, toCurrency);
            }
            return match;
        });
    }

    return { text: processedText, hasChanges };
}

function processCodePatterns(text) {
    let processedText = text;
    let hasChanges = false;

    for (const [code, currency] of Object.entries(CURRENCY_PATTERNS.codes)) {
        if (currency === toCurrency) continue;

        // Code before amount: "CAD 432.10"
        const regexBefore = new RegExp(`\\b${ code }\\s+([0-9,]+(?:\\.[0-9]{1,2})?)`, "g");
        processedText = processedText.replace(regexBefore, (match, amount) => {
            const numAmount = parseAmount(amount);
            const convertedAmount = convertCurrency(numAmount, currency);
            if (convertedAmount) {
                hasChanges = true;
                return formatConvertedAmount(convertedAmount, toCurrency);
            }
            return match;
        });

        // Code after amount: "432.10 CAD"
        const regexAfter = new RegExp(`([0-9,]+(?:\\.[0-9]{1,2})?)\\s+${ code }\\b`, "g");
        processedText = processedText.replace(regexAfter, (match, amount) => {
            const numAmount = parseAmount(amount);
            const convertedAmount = convertCurrency(numAmount, currency);
            if (convertedAmount) {
                hasChanges = true;
                return formatConvertedAmount(convertedAmount, toCurrency);
            }
            return match;
        });
    }

    return { text: processedText, hasChanges };
}

function processTextNode(node) {
    let text = node.nodeValue;
    let totalChanges;

    // Process symbol patterns
    const symbolResult = processSymbolPatterns(text);
    text = symbolResult.text;
    totalChanges = symbolResult.hasChanges;

    // Process code patterns
    const codeResult = processCodePatterns(text);
    text = codeResult.text;
    totalChanges = totalChanges || codeResult.hasChanges;

    return { text, hasChanges: totalChanges };
}

// DOM manipulation functions
function createConversionSpan(text, originalText) {
    const span = document.createElement("span");
    span.className = "currency-conversion currency-converted";
    span.textContent = text;
    span.setAttribute("data-original-currency", originalText);
    span.style.whiteSpace = "nowrap";
    return span;
}

function replaceTextNode(node, newText) {
    if (isReactControlled(node) ||
        node.parentElement?.classList?.contains("currency-conversion")) {
        return;
    }

    const span = createConversionSpan(newText, node.nodeValue);
    node.parentNode.replaceChild(span, node);
}

function cleanupConvertedClasses() {
    setTimeout(() => {
        const convertedElements = document.querySelectorAll(".currency-converted");
        convertedElements.forEach(el => el.classList.remove("currency-converted"));
    }, CONFIG.CLEANUP_DELAY);
}

// Main detection and conversion function
function detectAndConvertCurrencies() {
    const textNodes = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
        null
    );

    const nodesToUpdate = [];
    let node;

    // Detection phase
    while (node = textNodes.nextNode()) {
        if (shouldSkipNode(node)) continue;

        const text = node.nodeValue;
        if (detectCurrencyInText(text)) {
            nodesToUpdate.push(node);
        }
    }

    // Conversion phase
    nodesToUpdate.forEach(node => {
        const result = processTextNode(node);
        if (result.hasChanges) {
            replaceTextNode(node, result.text);
        }
    });

    cleanupConvertedClasses();
}

// API functions
async function fetchExchangeRates() {
    try {
        const response = await fetch(
            `${ CONFIG.API_URL }/${ CONFIG.API_KEY }/latest/${ toCurrency }`
        );

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${ response.status }`);
        }

        const data = await response.json();

        if (data.result !== 'success') {
            throw new Error(`API error: ${ data.result }`);
        }

        exchangeRates = data.conversion_rates;
    } catch (error) {
        console.error('Failed to fetch exchange rates:', error);
        removeConversions();
        throw error;
    }
}

// Cleanup functions
function removeConversions() {
    // Remove temporary converted class
    const convertedElements = document.querySelectorAll(".currency-converted");
    convertedElements.forEach(el => el.classList.remove("currency-converted"));

    // Remove all conversion spans
    const conversions = document.querySelectorAll(".currency-conversion");
    conversions.forEach(conv => {
        const original = conv.getAttribute("data-original-currency");
        if (original) {
            const textNode = document.createTextNode(original);
            conv.parentNode.replaceChild(textNode, conv);
        } else {
            conv.remove();
        }
    });
}

// Extension lifecycle functions
async function initializeExtension() {
    try {
        // Load saved currency preference
        const result = await new Promise(resolve => {
            chrome.storage.local.get("toCurrency", resolve);
        });

        if (result?.toCurrency) {
            toCurrency = result.toCurrency;
        }

        await fetchExchangeRates();

        if (requestIdleCallback) {
            requestIdleCallback(detectAndConvertCurrencies, { timeout: 2000 });
        } else {
            setTimeout(detectAndConvertCurrencies, 100);
        }

    } catch (error) {
        console.error('Extension initialization failed:', error);
        removeConversions();
    }
}

// Listen for storage changes
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.toCurrency) {
        const newCurrency = changes.toCurrency.newValue;
        if (newCurrency && newCurrency !== toCurrency) {
            removeConversions();
            toCurrency = newCurrency;
            initializeExtension().catch(error => {
                console.error('Error reinitializing extension:', error);
            });
        }
    }
});

// Initialize extension
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeExtension);
} else {
    initializeExtension();
}