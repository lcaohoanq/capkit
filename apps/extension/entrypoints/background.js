import { defineBackground } from "wxt/utils/define-background";
import { registerCapture } from "../worker.js";

export default defineBackground(registerCapture);
