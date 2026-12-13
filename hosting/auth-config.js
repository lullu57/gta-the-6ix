import { admin } from "better-auth/plugins/admin";
import { emailOTP } from "better-auth/plugins/email-otp";

export const cookiePrefix = "six-player";

export function providers(env) {
  const ready = Boolean(env.PLAYERS && env.DRIVES && env.BETTER_AUTH_SECRET?.length >= 32);
  return {
    google: Boolean(ready && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    email: Boolean(ready && env.LOGIN_MAIL === "cloudflare" && env.EMAIL),
  };
}

export function accountOptions(env, origin) {
  const { google } = providers(env);
  return {
    appName: "The 6ix",
    baseURL: origin,
    secret: env.BETTER_AUTH_SECRET,
    database: env.PLAYERS,
    telemetry: { enabled: false },
    advanced: {
      cookiePrefix,
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    session: { expiresIn: 7 * 86400, updateAge: 86400 },
    rateLimit: {
      enabled: true, storage: "database", window: 60, max: 40,
      customRules: {
        "/email-otp/send-verification-otp": { window: 600, max: 10 },
        "/sign-in/email-otp": { window: 600, max: 15 },
      },
    },
    socialProviders: google ? {
      google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET },
    } : {},
    plugins: [
      admin(),
      emailOTP({
        otpLength: 6, expiresIn: 300, allowedAttempts: 5, storeOTP: "hashed",
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== "sign-in" || !providers(env).email) throw Error("email unavailable");
          await env.EMAIL.send({
            from: { name: "The 6ix", email: "codes@login.playthe6ix.com" },
            to: email,
            subject: "Your sign-in code for The 6ix",
            text: "Your code is " + otp + ". Enter it on playthe6ix.com within five minutes. " +
              "Never share it. If you didn't request this code, you can ignore this email.",
          });
        },
      }),
    ],
  };
}
