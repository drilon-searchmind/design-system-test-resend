import ContractTemplate from "@/lib/db/models/contract-template";
import { STARTER_CONTRACT_TEMPLATES } from "@/lib/crm/contract-template-defaults";
import { connectDb } from "@/lib/db/mongoose";

await connectDb();
for (const t of STARTER_CONTRACT_TEMPLATES) {
  const result = await ContractTemplate.findOneAndUpdate(
    { key: t.key },
    {
      $set: {
        name: t.name,
        subject: t.subject,
        emailBodyMd: t.emailBodyMd,
        documentBodyMd: t.documentBodyMd,
        defaultType: t.defaultType,
        defaultNoticeDays: t.defaultNoticeDays,
        active: true,
      },
      $setOnInsert: {
        key: t.key,
        isDefault: false,
        isTest: false,
      },
    },
    { upsert: true, returnDocument: "after" },
  );
  console.log(result.createdAt?.getTime() === result.updatedAt?.getTime() ? "created" : "updated", t.key);
}
process.exit(0);
