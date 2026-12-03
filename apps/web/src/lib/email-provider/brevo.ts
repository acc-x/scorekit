import type { EmailProvider, SendEmailInput } from "./types";

export class EmailRejectedError extends Error {}

export function createBrevoEmailProvider(): EmailProvider {
  const apiKey = process.env.BREVO_API_KEY!;
  const defaultFromEmail = process.env.EMAIL_FROM;
  const defaultFromName = process.env.EMAIL_FROM_NAME ?? "ScoreKit";

  return {
    async sendEmail(input: SendEmailInput) {
      const payload = {
        sender: {
          email: input.senderEmail ?? defaultFromEmail,
          name: input.senderName ?? defaultFromName,
        },
        to: [input.to],
        subject: input.subject,
        htmlContent: input.htmlBody,
        textContent: input.textBody,
        attachment: input.attachments?.map((a) => ({
          name: a.name,
          content: a.content,
        })),
      };

      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: {
          "api-key": apiKey,
          "content-type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = await res.text();
        if (res.status >= 400 && res.status < 500) throw new EmailRejectedError(`Brevo rejected email (${res.status})`);
        throw new Error(`Brevo response uncertain (${res.status}): ${body}`);
      }
    },
  };
}
