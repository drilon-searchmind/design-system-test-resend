import {
  buildContractSigningUrl,
  generateContractAccessCode,
  hashContractAccessCode,
} from "@/lib/contracts/signing-token";
import { sendPostmarkEmail } from "@/lib/email/postmark";
import Contract from "@/lib/db/models/contract";
import ContractSigningInvite from "@/lib/db/models/contract-signing-invite";
import { connectDb } from "@/lib/db/mongoose";

/** Reminder cadence after send: day 3, 7, 14 */
const REMINDER_DAYS = [3, 7, 14];

/**
 * Send automatic signature reminders for pending invites.
 * @returns {Promise<{ checked: number; sent: number; errors: string[] }>}
 */
export async function processContractSigningReminders() {
  await connectDb();
  const now = Date.now();
  /** @type {string[]} */
  const errors = [];
  let sent = 0;

  const invites = await ContractSigningInvite.find({
    status: { $in: ["pending", "unlocked"] },
    expiresAt: { $gt: new Date() },
    reminderCount: { $lt: REMINDER_DAYS.length },
  })
    .sort({ sentAt: 1 })
    .limit(40);

  for (const invite of invites) {
    const sentAt = invite.sentAt instanceof Date ? invite.sentAt.getTime() : 0;
    if (!sentAt) continue;
    const daysSince = (now - sentAt) / (24 * 60 * 60 * 1000);
    const count = typeof invite.reminderCount === "number" ? invite.reminderCount : 0;
    const nextGate = REMINDER_DAYS[count];
    if (nextGate == null || daysSince < nextGate) continue;

    if (invite.lastReminderAt) {
      const sinceLast =
        (now - new Date(invite.lastReminderAt).getTime()) / (24 * 60 * 60 * 1000);
      if (sinceLast < 2) continue;
    }

    try {
      const contract = await Contract.findById(invite.contractId).select("label").lean();
      const label =
        contract && typeof contract === "object" ?
          String(contract.label ?? "Aftale")
        : "Aftale";
      const signingUrl = buildContractSigningUrl(String(invite.token));
      // Rotate access code on reminder so the e-mail stays useful
      const accessCode = generateContractAccessCode();
      invite.accessCodeHash = hashContractAccessCode(accessCode);

      await sendPostmarkEmail({
        to: String(invite.signerEmail),
        subject: `Påmindelse: underskriv «${label}»`,
        textBody: `Hej ${invite.signerName || ""},

Dette er en venlig påmindelse om, at aftalen «${label}» for ${invite.clientName || "jer"} stadig afventer underskrift.

Åbn linket for at læse og underskrive:
${signingUrl}

Adgangskode: ${accessCode}

Venlig hilsen
Searchmind`,
        kind: "contract",
        signingUrl,
        accessCode,
        clientName: String(invite.clientName ?? ""),
        contractLabel: label,
        senderName: "Searchmind",
        tag: "contract-reminder",
      });

      invite.reminderCount = count + 1;
      invite.lastReminderAt = new Date();
      if (!Array.isArray(invite.viewEvents)) invite.viewEvents = [];
      invite.viewEvents.push({ at: new Date(), kind: "reminded" });
      await invite.save();
      sent += 1;
    } catch (err) {
      errors.push(err instanceof Error ? err.message : "reminder failed");
    }
  }

  return { checked: invites.length, sent, errors };
}
