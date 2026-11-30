import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { preventIOSFocusZoom } from "./lib/device";

preventIOSFocusZoom();

createRoot(document.getElementById("root")!).render(<App />);
