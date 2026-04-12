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
      outboundLog.push({
        id: `console-${Date.now()}-${outboundLog.length + 1}`,
        phone,
        body,
        createdAt: new Date().toISOString()
      });

      console.log(`[console-whatsapp] ${phone}: ${body}`);
    }
  };
}
