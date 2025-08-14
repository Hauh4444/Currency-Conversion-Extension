document.addEventListener("DOMContentLoaded", () => {
    const toggleBtn = document.getElementById("toggleBtn");

    chrome.storage.local.get(["enabled"], (result) => {
        const isEnabled = result.enabled || false;
        updateButton(isEnabled);
    });

    toggleBtn.addEventListener("click", () => {
        chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
            const activeTab = tabs[0];
            if (activeTab.url.startsWith("chrome://") || activeTab.url.startsWith("chrome-extension://")) {
                alert("Cannot run on Chrome internal pages. Please try on a regular website.");
                return;
            }

            await chrome.tabs.sendMessage(activeTab.id, {action: "toggle"}, (response) => {
                if (chrome.runtime.lastError) {
                    console.error("Error:", chrome.runtime.lastError);
                    alert("Please refresh the page and try again.");
                    return;
                }

                if (response) {
                    chrome.storage.local.set({enabled: response.enabled});
                    updateButton(response.enabled);
                }
            });
        });
    });

    function updateButton(isEnabled) {
        if (isEnabled) {
            toggleBtn.textContent = "Disable";
            toggleBtn.className = "enabled";
        } else {
            toggleBtn.textContent = "Enable";
            toggleBtn.className = "disabled";
        }
    }
});