import { env } from "../config/env";
import type { WhatsappProvider } from "./types";

export function createMetaCloudWhatsappProvider(): WhatsappProvider {
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    throw new Error("WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID are required for Meta provider.");
  }

  return {
    kind: "meta",
    async sendTextMessage(phone, body) {
      const response = await fetch(
        `https://graph.facebook.com/${env.WHATSAPP_GRAPH_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
            "content-type": "application/json"
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: phone,
            type: "text",
            text: {
              body
            }
          })
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        const error = new Error(errorText || `Meta WhatsApp request failed with status ${response.status}`) as Error & {
          httpStatus?: number;
        };
        error.httpStatus = response.status;
        throw error;
      }

      const payload = (await response.json()) as {
        messages?: Array<{
          id?: string;
        }>;
      };

      return {
        providerMessageId: payload.messages?.[0]?.id,
        httpStatus: response.status
      };
    }
  };
}
