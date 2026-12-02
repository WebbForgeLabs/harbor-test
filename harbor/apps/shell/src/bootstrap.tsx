import { createRoot } from "react-dom/client"
import { App } from "./App"
import "../../../libs/ui/src/harbor.css"

const root = document.getElementById("root")
if (root) {
  createRoot(root).render(<App />)
}
