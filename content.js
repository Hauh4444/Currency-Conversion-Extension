const exchangeRates = {
    "EUR": 1.10, "GBP": 1.27, "JPY": 0.0068, "CAD": 0.74,
    "AUD": 0.67, "CHF": 1.09, "SEK": 0.094, "INR": 0.012,
    "BRL": 0.20, "USD": 1.00
};

const currencyPatterns = {
    "€": "EUR", "£": "GBP", "¥": "JPY", "$": "USD",
    "CAD": "CAD", "AUD": "AUD", "CHF": "CHF", "SEK": "SEK",
    "₹": "INR", "R$": "BRL"
};

let isEnabled = false;

function convertToUSD(amount, fromCurrency) {
    const rate = exchangeRates[fromCurrency];
    if (!rate) return null;
    if (fromCurrency === "USD") return amount;
    return (amount * rate / 100).toFixed(2);
}

function isReactControlled(node) {
    let element = node.parentElement;

    while (element) {
        if (element.hasAttribute("data-reactroot") || Object.keys(element.dataset).some(k => k.startsWith("react"))) {
            return true;
        }
        element = element.parentElement;
    }

    return false;
}

function detectAndConvertCurrencies() {
    if (!isEnabled) return;

    const textNodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);

    const nodesToUpdate = [];
    let node;

    while (node = textNodes.nextNode()) {
        if (node.nodeValue.trim() === "" || node.parentElement.classList.contains("currency-conversion")) {
            continue;
        }

        let text = node.nodeValue;
        let hasConversion = false;

        for (const [symbol, _] of Object.entries(currencyPatterns)) {
            const escapedSymbol = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

            const regexBefore = new RegExp(`(${escapedSymbol})[\\s\u00A0]?([0-9,]+(?:\\.[0-9]{2})?)`, "g");
            const regexAfter = new RegExp(`([0-9,]+(?:\\.[0-9]{2})?)[\\s\u00A0]?(${escapedSymbol})`, "g");

            if (regexBefore.test(text) || regexAfter.test(text)) {
                hasConversion = true;
                break;
            }
        }

        if (hasConversion) {
            nodesToUpdate.push(node);
        }
    }

    nodesToUpdate.forEach(node => {
        let text = node.nodeValue;

        for (const [symbol, code] of Object.entries(currencyPatterns)) {
            const escapedSymbol = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

            const regexBefore = new RegExp(`(${escapedSymbol})[\\s\u00A0]?([0-9,]+(?:\\.[0-9]{2})?)`, "g");
            text = text.replace(regexBefore, (match, _, amount) => {
                const numAmount = parseFloat(amount.replace(/,/g, ""));
                const usdAmount = convertToUSD(numAmount, code);
                if (usdAmount && code !== "USD") {
                    return `$${usdAmount}`;
                }
                return match;
            });

            const regexAfter = new RegExp(`([0-9,]+(?:\\.[0-9]{2})?)[\\s\u00A0]?(${escapedSymbol})`, "g");
            text = text.replace(regexAfter, (match, amount, _) => {
                const numAmount = parseFloat(amount.replace(/,/g, ""));
                const usdAmount = convertToUSD(numAmount, code);
                if (usdAmount && code !== "USD") {
                    return `$${usdAmount}`;
                }
                return match;
            });
        }

        if (!isReactControlled(node) && !node.parentElement.classList.contains("currency-conversion")) {
            const span = document.createElement("span");
            span.className = "currency-conversion";
            span.textContent = text;
            span.setAttribute("data-original-currency", node.nodeValue);
            span.style.whiteSpace = "nowrap";

            node.parentNode.replaceChild(span, node);
        }
    });
}

function removeConversions() {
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

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "toggle") {
        isEnabled = !isEnabled;

        chrome.storage.local.set({enabled: isEnabled}, () => {
            if (isEnabled) {
                detectAndConvertCurrencies();
            } else {
                removeConversions();
            }
            sendResponse({enabled: isEnabled});
        });

        return true;
    }
});

document.addEventListener("DOMContentLoaded", () => {
    initializeExtension();
});

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeExtension);
} else {
    initializeExtension();
}

function initializeExtension() {
    chrome.storage.local.get(["enabled"], (result) => {
        isEnabled = result.enabled || false;

        if (isEnabled) {
            requestIdleCallback ? requestIdleCallback(detectAndConvertCurrencies) : setTimeout(detectAndConvertCurrencies, 100);
        }
    });
}