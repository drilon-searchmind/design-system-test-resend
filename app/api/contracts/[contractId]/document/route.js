import mongoose from "mongoose";
import { NextResponse } from "next/server";

import { renderContractPdf } from "@/lib/contracts/contract-document-pdf";
import { renderContractDocumentHtml } from "@/lib/contracts/contract-document-html";
import { buildContractVars, withAgreementDetails } from "@/lib/contracts/contract-vars";
import {
  hasUnresolvedContractTokens,
  renderContractTemplateText,
} from "@/lib/email/contract-template-render";
import Client from "@/lib/db/models/client";
import Contract from "@/lib/db/models/contract";
import { connectDb } from "@/lib/db/mongoose";
import { requireSession } from "@/lib/server/require-session";

/**
 * Printbart kontraktdokument (kontrakttekst + underskriftsoplysninger).
 * Åbn i browseren og vælg "Gem som PDF" (`?print=1` åbner print-dialogen direkte).
 *
 * @param {import('next/server').NextRequest} req
 * @param {{ params: Promise<{ contractId: string }> }} ctx
 */
export async function GET(req, ctx) {
  const authResult = await requireSession();
  if ("response" in authResult) return authResult.response;

  const { contractId } = await ctx.params;
  await connectDb();

  const byId = mongoose.isValidObjectId(contractId);
  const doc = await Contract.findOne(byId ? { _id: contractId } : { key: contractId }).lean();
  if (!doc) return NextResponse.json({ error: "Kontrakt ikke fundet" }, { status: 404 });

  const prospect = /** @type {Record<string, unknown> | undefined} */ (doc.prospect);
  let clientName = prospect?.name ? String(prospect.name) : "";
  let clientCvr = prospect?.cvr ? String(prospect.cvr) : "";
  /** @type {{ name?: string } | null | undefined} */
  let primaryContact = null;
  if (doc.clientId) {
    const client = await Client.findById(doc.clientId).select("name cvr primaryContact").lean();
    if (client?.name) clientName = String(client.name);
    if (client?.cvr) clientCvr = String(client.cvr);
    primaryContact = /** @type {{ name?: string } | null | undefined} */ (client?.primaryContact);
  }

  let body =
    typeof doc.documentBodyMd === "string" && doc.documentBodyMd.trim() ?
      doc.documentBodyMd
    : "_Kontrakten har endnu ingen tekst._";

  // Ældre drafts / skabelon-kopier kan stadig have {{tokens}} — løs dem til preview/PDF.
  if (hasUnresolvedContractTokens(body)) {
    const vars = buildContractVars({
      clientName: clientName || "Kunden",
      signerName:
        typeof primaryContact?.name === "string" && primaryContact.name.trim() ?
          primaryContact.name.trim()
        : "Kunden",
      contractLabel: doc.label ? String(doc.label) : "Aftale",
      noticeDays: typeof doc.noticeDays === "number" ? doc.noticeDays : 90,
      paymentTerms:
        typeof doc.paymentTerms === "string" && doc.paymentTerms.trim() ?
          doc.paymentTerms.trim()
        : undefined,
      cvr: clientCvr,
      value: typeof doc.value === "number" ? doc.value : undefined,
      currency: String(doc.currency ?? "DKK"),
      serviceLines:
        Array.isArray(doc.serviceLines) ?
          doc.serviceLines.map((l) => ({
            key: String(l?.key ?? ""),
            name: String(l?.name ?? l?.key ?? ""),
            amount: Number(l?.amount ?? 0),
            billing: l?.billing ? String(l.billing) : undefined,
            departmentKey: l?.departmentKey ? String(l.departmentKey) : undefined,
          }))
        : undefined,
      type: String(doc.type ?? "retainer"),
      startDate: doc.startDate,
      renewalDate: doc.renewalDate,
      endDate: doc.endDate,
    });
    body = renderContractTemplateText(withAgreementDetails(body, vars), {
      ...vars,
      signingUrl: "",
      accessCode: "",
    });
  }

  const signature =
    doc.signedAt ?
      {
        name: doc.signedByName ? String(doc.signedByName) : undefined,
        email: doc.signedByEmail ? String(doc.signedByEmail) : undefined,
        title: doc.signedByTitle ? String(doc.signedByTitle) : undefined,
        company: doc.signedByCompany ? String(doc.signedByCompany) : undefined,
        signedAt: doc.signedAt,
        ip: doc.signatureIp ? String(doc.signatureIp) : undefined,
        hash: doc.signatureDocumentHash ? String(doc.signatureDocumentHash) : undefined,
      }
    : null;
  const title = doc.label ? String(doc.label) : "Aftale";

  if (req.nextUrl.searchParams.get("format") === "pdf") {
    const pdf = await renderContractPdf({ title, clientName, clientCvr, bodyMd: body, signature });
    const safe = title.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "aftale";
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safe}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const html = renderContractDocumentHtml({
    title,
    clientName,
    clientCvr,
    bodyMd: body,
    signature,
    autoPrint: req.nextUrl.searchParams.get("print") === "1",
  });

  return new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
