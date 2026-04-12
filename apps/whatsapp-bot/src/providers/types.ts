export interface WhatsappProvider {
  kind: "console" | "meta";
  sendTextMessage: (phone: string, body: string) => Promise<void>;
}
