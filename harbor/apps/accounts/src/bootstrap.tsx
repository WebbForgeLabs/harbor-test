import { createRoot } from "react-dom/client"
import Page from "./Page"
import "../../../libs/ui/src/harbor.css"

const root = document.getElementById("root")
if (root) {
  createRoot(root).render(<Page />)
}
