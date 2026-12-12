import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";
import { BrowserRouter as Router } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";

import { beforeSendPublic } from './publicAnalytics.mjs';

const root = document.getElementById("root");
const site = (
  <React.StrictMode>
    <Router>
      <App />
      {!__SHOP_PREVIEW__ && <Analytics beforeSend={beforeSendPublic} />}
    </Router>
  </React.StrictMode>
);
if (root.dataset.page === "home" && /^\/(home\/?)?$/.test(location.pathname)) {
  ReactDOM.hydrateRoot(root, site);
} else {
  ReactDOM.createRoot(root).render(site);
}
