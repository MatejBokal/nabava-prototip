import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { preventIOSFocusZoom } from "./lib/device";
import { trackKeyboardOffset } from "./lib/keyboardOffset";

preventIOSFocusZoom();
trackKeyboardOffset();

createRoot(document.getElementById("root")!).render(<App />);
