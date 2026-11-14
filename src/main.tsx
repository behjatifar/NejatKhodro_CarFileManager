import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

// تنها نقطه ورود UI: React را در ریشه HTML mount می‌کند.
// StrictMode در محیط توسعه، side effectهای ناامن را زودتر آشکار می‌کند.
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
