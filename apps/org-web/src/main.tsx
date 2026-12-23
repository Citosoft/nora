import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import { capturePendingInvite } from "./logic/pendingInvite";
import { AdminApp } from "./views/AdminApp";

const root = document.getElementById("root");
if (root === null) throw new Error("Missing #root");
// Before anything else loads, so the invite code never reaches Clerk in this page's address.
capturePendingInvite();
createRoot(root).render(<StrictMode><AdminApp /></StrictMode>);
