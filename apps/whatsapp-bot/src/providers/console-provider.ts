import type { WhatsappProvider } from "./types";

interface OutboundLogEntry {
  id: string;
  phone: string;
  body: string;
  createdAt: string;
}

const outboundLog: OutboundLogEntry[] = [];

export function getConsoleOutboundLog() {
  return outboundLog;
}

export function createConsoleWhatsappProvider(): WhatsappProvider {
  return {
    kind: "console",
    async sendTextMessage(phone, body) {
      const id = `console-${Date.now()}-${outboundLog.length + 1}`;

      outboundLog.push({
        id,
        phone,
        body,
        createdAt: new Date().toISOString()
      });

      console.log(`[console-whatsapp] ${phone}: ${body}`);

      return {
        providerMessageId: id,
        httpStatus: 200
      };
    }
  };
}
