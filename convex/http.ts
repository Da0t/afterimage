import { httpRouter } from "convex/server";
import { preflight, receive, send } from "./assets";

const http = httpRouter();
http.route({ path: "/assets", method: "POST", handler: receive });
http.route({ path: "/assets", method: "OPTIONS", handler: preflight });
http.route({ pathPrefix: "/assets/", method: "GET", handler: send });
http.route({ pathPrefix: "/assets/", method: "OPTIONS", handler: preflight });
export default http;
