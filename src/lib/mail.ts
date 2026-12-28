import nodemailer from "nodemailer";
import { ApiError } from "./api";

export async function sendMail(to: string, subject: string, text: string) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST) {
    if (process.env.NODE_ENV === "production") throw new ApiError("ارسال ایمیل تنظیم نشده است.", 503);
    console.log(`[mail to ${to}] ${text}`);
    return;
  }
  const port = Number(SMTP_PORT || 465);
  await nodemailer
    .createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } })
    .sendMail({ from: SMTP_FROM || SMTP_USER, to, subject, text });
}
