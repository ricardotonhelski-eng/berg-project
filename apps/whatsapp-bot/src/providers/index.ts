import { env } from "../config/env";
import { createConsoleWhatsappProvider } from "./console-provider";
import { createMetaCloudWhatsappProvider } from "./meta-cloud-provider";

export function createWhatsappProvider() {
  return env.WHATSAPP_PROVIDER === "meta" ? createMetaCloudWhatsappProvider() : createConsoleWhatsappProvider();
}
