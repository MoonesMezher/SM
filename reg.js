// js/sw-register.js
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("/sw.js")
            /* .then(reg => console.log("Service Worker registered", reg))
            .catch(err => console.error("Service Worker failed", err)); */
    });
}