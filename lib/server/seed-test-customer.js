import { createHash } from "node:crypto";

import { monthKey } from "@/lib/crm/upsell-utils";
import Client from "@/lib/db/models/client";
import Contact from "@/lib/db/models/contact";
import Contract from "@/lib/db/models/contract";
import Department from "@/lib/db/models/department";
import Note from "@/lib/db/models/note";
import NpsResponse from "@/lib/db/models/nps-response";
import Task from "@/lib/db/models/task";
import TaskComment from "@/lib/db/models/task-comment";
import TeamMember from "@/lib/db/models/team-member";
import TimeEntry from "@/lib/db/models/time-entry";
import Upsell from "@/lib/db/models/upsell";
import MeetingDraft from "@/lib/db/models/meeting-draft";
import User from "@/lib/db/models/user";
import { connectDb } from "@/lib/db/mongoose";

export const TEST_CUSTOMER_SLUG = "c-testkunde-aps";
const TEST = { isTest: true };

/** @param {number} days */
function daysAgo(days, hour = 10) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d;
}
/** @param {number} days */
function daysFromNow(days) {
  return daysAgo(-days, 12);
}

const CONTRACT_BODY = `# Samarbejdsaftale — Testkunde ApS

## 1. Ydelser
- SEO (9.000 kr / md)
- PPC (7.000 kr / md)

## 2. Vederlag
Månedligt vederlag (MRR): **16.000 kr** ekskl. moms, faktureret månedligt forud.

## 3. Varighed
Aftalen løber til den opsiges med **90 dages** varsel.

*Dette er en testkontrakt til intern afprøvning.*
`;

/** Fjern testkunden og alt der hører til den. */
export async function removeTestCustomer() {
  await connectDb();
  const client = await Client.findOne({ slug: TEST_CUSTOMER_SLUG }).select("_id").lean();
  if (!client) return { removed: false };
  const clientId = client._id;
  await Promise.all([
    Task.deleteMany({ clientId }),
    TaskComment.deleteMany({ clientId }),
    TimeEntry.deleteMany({ clientId }),
    Contact.deleteMany({ clientId }),
    Contract.deleteMany({ clientId }),
    Upsell.deleteMany({ clientId }),
    NpsResponse.deleteMany({ clientId }),
    Note.deleteMany({ clientId }),
    MeetingDraft.deleteMany({ clientId }),
  ]);
  await Client.deleteOne({ _id: clientId });
  return { removed: true };
}

export async function getTestCustomerStatus() {
  await connectDb();
  const client = await Client.findOne({ slug: TEST_CUSTOMER_SLUG }).select("_id name").lean();
  if (!client) return { exists: false };
  const clientId = client._id;
  const [tasks, contracts, upsells, timeEntries, contacts] = await Promise.all([
    Task.countDocuments({ clientId }),
    Contract.countDocuments({ clientId }),
    Upsell.countDocuments({ clientId }),
    TimeEntry.countDocuments({ clientId }),
    Contact.countDocuments({ clientId }),
  ]);
  return {
    exists: true,
    name: String(client.name ?? ""),
    slug: TEST_CUSTOMER_SLUG,
    counts: { tasks, contracts, upsells, timeEntries, contacts },
  };
}

/**
 * Opret (eller genopret) testkunden med så meget data som muligt.
 * Bruger de rigtige afdelinger og medarbejdere til tildeling; alt oprettet har isTest=true,
 * så det kun vises/tælles når testkunden er slået til i Indstillinger.
 */
export async function seedTestCustomer() {
  await connectDb();
  await removeTestCustomer();

  const [departments, members] = await Promise.all([
    Department.find({ $or: [{ isTest: false }, { isTest: { $exists: false } }] }).lean(),
    TeamMember.find({
      active: { $ne: false },
      $or: [{ isTest: false }, { isTest: { $exists: false } }],
    }).lean(),
  ]);
  if (!members.length) {
    throw new Error("Ingen medarbejdere i databasen — importér eller opret team først.");
  }

  const deptKeys = departments.map((d) => String(d.key));
  /** @param {string} key */
  const deptDoc = (key) => departments.find((d) => d.key === key);
  const pickDepts = ["seo", "ppc", "social", "content"].filter((k) => deptKeys.includes(k));
  const usedDepts = pickDepts.length ? pickDepts : deptKeys.slice(0, 3);

  /** Ét medlem pr. afdeling hvis muligt, ellers fyld op med andre. */
  /** @type {Record<string, import('mongoose').FlattenMaps<Record<string, unknown>>>} */
  const memberByDept = {};
  for (const k of usedDepts) {
    const m = members.find((x) => x.departmentKey === k);
    if (m) memberByDept[k] = m;
  }
  const team = [...new Set(Object.values(memberByDept))];
  for (const m of members) {
    if (team.length >= 4) break;
    if (!team.includes(m)) team.push(m);
  }
  const owner = memberByDept.ppc ?? memberByDept.seo ?? team[0];
  /** @param {number} i */
  const member = (i) => team[i % team.length];
  /** @param {string} k */
  const deptKeyFor = (k, i) => (usedDepts.includes(k) ? k : (usedDepts[i % usedDepts.length] ?? k));
  const seoKey = deptKeyFor("seo", 0);
  const ppcKey = deptKeyFor("ppc", 1);
  const socialKey = deptKeyFor("social", 2);
  const contentKey = deptKeyFor("content", 3);

  const now = new Date();
  const ym = monthKey(now.getFullYear(), now.getMonth() + 1);
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevYm = monthKey(prev.getFullYear(), prev.getMonth() + 1);
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const nextYm = monthKey(next.getFullYear(), next.getMonth() + 1);

  // ── Kunde ───────────────────────────────────────────────────────────────
  // MRR = retainerAmount (12.000, inkl. tidligere MRR-opsalg på 4.000) + aktiv kontrakt (16.000) = 28.000
  const budgets = { [seoKey]: 14000, [ppcKey]: 9000, [socialKey]: 5000 };
  const client = await Client.create({
    ...TEST,
    slug: TEST_CUSTOMER_SLUG,
    name: "Testkunde ApS",
    industry: "Test / e-commerce",
    logoInitials: "TK",
    hue: 168,
    currency: "DKK",
    cvr: "99999999",
    retainerAmount: 12000,
    oneOffWebAmount: 20000,
    oneOffWebMonth: (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    })(),
    serviceAgreementAnnual: 24000,
    serviceBudgets: budgets,
    commercialLog: [
      {
        at: daysAgo(70),
        by: String(owner.name ?? "Test"),
        note: "Opsalg: Løft i løbende PPC-budget",
        changes: { retainerAmount: { from: 8000, to: 12000 } },
      },
      {
        at: daysAgo(180),
        by: "Kontrakt",
        note: "Underskrevet kontrakt: Retainer — SEO & PPC",
        changes: {
          [`serviceBudgets.${seoKey}`]: { from: 5000, to: 14000 },
          [`serviceBudgets.${ppcKey}`]: { from: 2000, to: 9000 },
        },
      },
    ],
    startedAt: daysAgo(420),
    renewalAt: daysFromNow(60),
    status: "active",
    health: "ok",
    ownerMemberKey: String(owner.key),
    ownerId: owner._id,
    allocation: { [seoKey]: 50, [ppcKey]: 32, [socialKey]: 18 },
    deptAssignees: Object.fromEntries(
      Object.entries(memberByDept).map(([k, m]) => [k, String(m.key)]),
    ),
    servicesActive: [seoKey, ppcKey, socialKey],
    tags: ["test", "e-commerce", "vækst"],
    primaryContact: {
      name: "Maja Testesen",
      title: "Marketingchef",
      email: "maja@testkunde.example",
      phone: "+45 20 00 00 01",
      isPrimary: true,
      lastContactedAt: daysAgo(6),
    },
    secondaryContact: {
      name: "Peter Prøve",
      title: "CEO",
      email: "peter@testkunde.example",
      phone: "+45 20 00 00 02",
    },
    hoursBudget: 60,
    monthlyProfitMargin: 38,
    utilisationHistory: [78, 84, 91, 88, 95, 86],
    npsInterval: "quarterly",
    npsSendEnabled: false,
    npsRecipientKind: "primary",
    lastActivityLabel: "Testkunde — opdateret lige nu",
    leadSource: "anbefaling",
    googleDriveUrl: "https://drive.google.com/drive/folders/test",
    annualAdjustmentPct: 3,
    lastContactedAt: daysAgo(6),
    agreementType: "Løbende",
    marketingStartMrr: 8000,
    marketingUpsellMrr: 4000,
    infoMd:
      "<h3>Om testkunden</h3><p>Fiktiv e-commerce-kunde oprettet til test af hele CRM'et. Slå den til/fra under <strong>Indstillinger</strong>.</p><ul><li>Fokus: SEO + PPC + Paid Social</li><li>Kontakt: Maja (marketing)</li></ul>",
    apexIndeks: {
      indeks: 112,
      status: "ok",
      businessCategory: "E-commerce",
      headlineMetric: "Omsætning (YoY)",
      aggregation: "customer",
      partial: false,
      customerCount: 1,
      computedAt: daysAgo(1),
      fetchedAt: daysAgo(0),
      perChannel: { seo: 118, ppc: 105, social: 109 },
    },
  });

  // ── Kontakter ───────────────────────────────────────────────────────────
  const contacts = await Contact.create(
    [
      {
        name: "Maja Testesen",
        title: "Marketingchef",
        email: "maja@testkunde.example",
        phone: "+45 20 00 00 01",
        isPrimary: true,
        lastContactedAt: daysAgo(6, 11),
        createdAt: daysAgo(400, 10),
        updatedAt: daysAgo(6, 11),
      },
      {
        name: "Peter Prøve",
        title: "CEO",
        email: "peter@testkunde.example",
        phone: "+45 20 00 00 02",
        lastContactedAt: daysAgo(40),
        createdAt: daysAgo(400, 10),
        updatedAt: daysAgo(40, 9),
      },
      {
        name: "Sofie Sandkasse",
        title: "Webudvikler",
        email: "sofie@testkunde.example",
        phone: "+45 20 00 00 03",
        createdAt: daysAgo(15, 12),
        updatedAt: daysAgo(15, 12),
      },
    ].map((c) => ({ ...TEST, clientId: client._id, ...c })),
  );
  void contacts;

  // ── Kontrakter ──────────────────────────────────────────────────────────
  const signedAt = daysAgo(180);
  const hash = createHash("sha256").update(CONTRACT_BODY).digest("hex");
  const signedFields = (/** @type {Date} */ at) => ({
    signedAt: at,
    signedBy: "Maja Testesen",
    signedByName: "Maja Testesen",
    signedByEmail: "maja@testkunde.example",
    signedByTitle: "Marketingchef",
    signedByCompany: "Testkunde ApS",
    signatureIp: "203.0.113.7",
    signatureDocumentHash: hash,
    consentAcceptedAt: at,
  });
  await Contract.create([
    {
      ...TEST,
      ...signedFields(signedAt),
      key: `${TEST_CUSTOMER_SLUG}-retainer`,
      clientId: client._id,
      clientSlug: client.slug,
      type: "retainer",
      label: "Retainer — SEO & PPC",
      value: 16000,
      currency: "DKK",
      status: "active",
      startDate: signedAt,
      renewalDate: daysFromNow(60),
      noticeDays: 90,
      termsSummary: "Løbende SEO + PPC, 90 dages opsigelse.",
      documentBodyMd: CONTRACT_BODY,
      servicesActive: [seoKey, ppcKey],
      serviceLines: [
        { key: seoKey, name: "SEO", amount: 9000 },
        { key: ppcKey, name: "PPC", amount: 7000 },
      ],
      commercialAppliedAt: signedAt,
    },
    {
      ...TEST,
      key: `${TEST_CUSTOMER_SLUG}-tillaeg-social`,
      clientId: client._id,
      clientSlug: client.slug,
      type: "retainer",
      label: "Tillæg — Paid Social",
      value: 5000,
      currency: "DKK",
      status: "pending_signature",
      startDate: daysFromNow(7),
      noticeDays: 90,
      termsSummary: "Tillæg afventer underskrift — tæller ikke i MRR endnu.",
      documentBodyMd: "# Tillæg — Paid Social\n\nMånedligt vederlag: **5.000 kr**.\n",
      servicesActive: [socialKey],
      serviceLines: [{ key: socialKey, name: "Paid Social", amount: 5000 }],
    },
    {
      ...TEST,
      ...signedFields(daysAgo(400)),
      key: `${TEST_CUSTOMER_SLUG}-web-projekt`,
      clientId: client._id,
      clientSlug: client.slug,
      type: "project",
      label: "Projekt — Webshop relaunch",
      value: 45000,
      currency: "DKK",
      status: "ended",
      startDate: daysAgo(400),
      endDate: daysAgo(300),
      termsSummary: "Afsluttet engangsprojekt.",
      documentBodyMd: "# Projekt — Webshop relaunch\n\nEngangsbeløb: **45.000 kr**.\n",
    },
    {
      ...TEST,
      ...signedFields(daysAgo(12)),
      key: `${TEST_CUSTOMER_SLUG}-web-engang`,
      clientId: client._id,
      clientSlug: client.slug,
      type: "one_off",
      label: "Engangs — Landingpage",
      value: 20000,
      currency: "DKK",
      status: "active",
      startDate: daysAgo(12),
      termsSummary: "Engangs web (20.000 kr).",
      documentBodyMd: "# Engangs — Landingpage\n\nEngangsbeløb: **20.000 kr**.\n",
      serviceLines: [{ key: "oneoff-web", name: "Web (engangs)", amount: 20000 }],
      commercialAppliedAt: daysAgo(12),
      createdAt: daysAgo(12),
      updatedAt: daysAgo(12),
    },
  ].map((row, i) => {
    // Backdate timestamps så aktivitetsloggen følger kontraktforløbet
    if (i === 0) return { ...row, createdAt: signedAt, updatedAt: signedAt };
    if (i === 1) return { ...row, createdAt: daysAgo(3), updatedAt: daysAgo(3) };
    if (i === 2) {
      return { ...row, createdAt: daysAgo(400), updatedAt: daysAgo(300) };
    }
    return row;
  }));

  // ── Opsalg (alle tre typer) ─────────────────────────────────────────────
  await Upsell.create([
    {
      ...TEST,
      clientId: client._id,
      clientSlug: client.slug,
      type: "one_time",
      amount: 20000,
      periodFrom: ym,
      periodTo: ym,
      soldBy: String(member(0).name),
      soldByKey: String(member(0).key),
      soldAt: daysAgo(12),
      department: "web",
      description: "Web (engangs) via kontrakt «Engangs — Landingpage»",
      createdBy: "Testkunde",
      createdAt: daysAgo(12),
      updatedAt: daysAgo(12),
    },
    {
      ...TEST,
      clientId: client._id,
      clientSlug: client.slug,
      type: "temporary_mrr",
      amount: 5000,
      periodFrom: ym,
      periodTo: nextYm,
      soldBy: String(member(1).name),
      soldByKey: String(member(1).key),
      soldAt: daysAgo(5),
      department: ppcKey,
      description: "Ekstra PPC-indsats i to måneder op til udsalg.",
      createdBy: "Testkunde",
      createdAt: daysAgo(5),
      updatedAt: daysAgo(5),
    },
    {
      ...TEST,
      clientId: client._id,
      clientSlug: client.slug,
      type: "mrr_increase",
      amount: 4000,
      periodFrom: prevYm,
      periodTo: prevYm,
      soldBy: String(member(2).name),
      soldByKey: String(member(2).key),
      soldAt: daysAgo(70),
      department: ppcKey,
      description: "Løft i løbende PPC-budget (allerede lagt i retaineren).",
      createdBy: "Testkunde",
      createdAt: daysAgo(70),
      updatedAt: daysAgo(70),
    },
  ]);

  // ── Opgaver (kronologisk forløb til aktivitetslog) ──────────────────────
  /** @type {{ key: string; title: string; hint?: string; dept: string; who: number; status: string; priority: string; due: Date; est: number; logged: number; billable?: boolean; done?: Date; created: Date; closure?: string; createdBy?: number }[]} */
  const TASKS = [
    {
      key: "kickoff",
      title: "Kick-off møde & mål",
      dept: seoKey,
      who: 1,
      status: "done",
      priority: "medium",
      due: daysAgo(28),
      est: 2,
      logged: 2,
      done: daysAgo(28, 15),
      created: daysAgo(35, 9),
      closure: "Mål for Q aftalt med Maja — fokus på ROAS og organisk trafik.",
    },
    {
      key: "old",
      title: "A/B test — social creatives",
      dept: socialKey,
      who: 2,
      status: "cancelled",
      priority: "low",
      due: daysAgo(18),
      est: 4,
      logged: 0.5,
      done: daysAgo(16, 11),
      created: daysAgo(25, 10),
      closure: "Kunden pausede testen midlertidigt.",
    },
    {
      key: "report",
      title: "Månedsrapport — forrige måned",
      dept: ppcKey,
      who: 0,
      status: "done",
      priority: "medium",
      due: daysAgo(8),
      est: 3,
      logged: 3.25,
      done: daysAgo(8, 16),
      created: daysAgo(14, 9),
      closure: "Rapport sendt til Maja — CPC ned 8 % MoM.",
    },
    {
      key: "audit",
      title: "Teknisk SEO-audit",
      hint: "Crawl + Core Web Vitals",
      dept: seoKey,
      who: 0,
      status: "doing",
      priority: "high",
      due: daysAgo(1),
      est: 12,
      logged: 7.5,
      created: daysAgo(21, 10),
    },
    {
      key: "pmax",
      title: "Byg PMax feed",
      dept: ppcKey,
      who: 1,
      status: "todo",
      priority: "medium",
      due: daysAgo(4),
      est: 8,
      logged: 1,
      created: daysAgo(12, 11),
    },
    {
      key: "ppc-review",
      title: "PPC budget review (Search)",
      dept: ppcKey,
      who: 1,
      status: "review",
      priority: "high",
      due: daysFromNow(2),
      est: 5,
      logged: 4,
      created: daysAgo(10, 9),
    },
    {
      key: "social-creative",
      title: "Paid social — creatives v2",
      dept: socialKey,
      who: 2,
      status: "blocked",
      priority: "high",
      due: daysFromNow(4),
      est: 8,
      logged: 2,
      created: daysAgo(9, 14),
    },
    {
      key: "kw",
      title: "Søgeordsanalyse Q-næste",
      dept: seoKey,
      who: 0,
      status: "todo",
      priority: "medium",
      due: daysFromNow(9),
      est: 6,
      logged: 0,
      created: daysAgo(5, 10),
    },
    {
      key: "content-brief",
      title: "Kvartals content brief",
      dept: contentKey,
      who: 3,
      status: "todo",
      priority: "low",
      due: daysFromNow(14),
      est: 4,
      logged: 0,
      created: daysAgo(4, 11),
    },
    {
      key: "internal",
      title: "Intern: opdater kundeprofil",
      dept: ppcKey,
      who: 1,
      status: "todo",
      priority: "low",
      due: daysFromNow(3),
      est: 1,
      logged: 0.5,
      billable: false,
      created: daysAgo(2, 8),
    },
  ];
  /** @type {Record<string, import('mongoose').Document & { _id: unknown }>} */
  const taskByKey = {};
  for (const t of TASKS) {
    const m = member(t.who);
    const creatorMember =
      t.key === "kickoff" || t.key === "audit" || t.key === "report" ? owner : member(typeof t.createdBy === "number" ? t.createdBy : 0);
    taskByKey[t.key] = await Task.create({
      ...TEST,
      clientId: client._id,
      clientSlug: client.slug,
      clientCvr: "99999999",
      title: t.title,
      hint: t.hint,
      description: `<p>${t.title} — del af testkundens realistiske forløb.</p>`,
      departmentKey: t.dept,
      departmentId: deptDoc(t.dept)?._id,
      assigneeMemberKey: String(m.key),
      assigneeMemberKeys: [String(m.key)],
      assigneeId: m._id,
      createdByMemberKey: String(creatorMember.key),
      createdByMemberId: creatorMember._id,
      status: t.status,
      priority: t.priority,
      dueDate: t.due,
      estimateHours: t.est,
      loggedHours: t.logged,
      billable: t.billable !== false,
      completedAt: t.done,
      closureSummary: t.closure,
      createdAt: t.created,
      updatedAt: t.done ?? daysAgo(Math.max(0, Math.round((Date.now() - t.created.getTime()) / 86400000) - 1), 16),
    });
  }

  // Delopgaver under SEO-audit
  const subSpecs = [
    { title: "Crawl af shop", status: "done", due: daysAgo(5), created: daysAgo(20, 11), done: daysAgo(5, 14) },
    { title: "Gennemgå Core Web Vitals", status: "doing", due: daysAgo(1), created: daysAgo(18, 10) },
    { title: "Skriv anbefalinger", status: "todo", due: daysFromNow(2), created: daysAgo(7, 9) },
  ];
  for (const s of subSpecs) {
    const m = member(0);
    await Task.create({
      ...TEST,
      clientId: client._id,
      clientSlug: client.slug,
      title: s.title,
      departmentKey: seoKey,
      departmentId: deptDoc(seoKey)?._id,
      assigneeMemberKey: String(m.key),
      assigneeMemberKeys: [String(m.key)],
      assigneeId: m._id,
      createdByMemberKey: String(owner.key),
      createdByMemberId: owner._id,
      status: s.status,
      priority: "medium",
      dueDate: s.due,
      estimateHours: 3,
      isSubTask: true,
      parentTaskId: taskByKey.audit._id,
      completedAt: s.done,
      createdAt: s.created,
      updatedAt: s.done ?? s.created,
    });
  }

  // Kommentarer med realistiske tidspunkter
  const commentSpecs = [
    { task: "kickoff", who: 1, days: 34, hour: 16, text: "Agenda sendt til Maja — hun bekræfter tid i morgen." },
    { task: "kickoff", who: 0, days: 28, hour: 16, text: "Kick-off afholdt. Noter ligger i Drive." },
    { task: "audit", who: 0, days: 19, hour: 11, text: "Crawl er kørt — 142 sider med manglende canonical." },
    { task: "audit", who: 0, days: 6, hour: 15, text: "CWV: LCP stadig over 2.5s på PDP — prioriteres i anbefalinger." },
    { task: "audit", who: 1, days: 2, hour: 9, text: "Kan du sende et udkast til kunden inden fredag?" },
    { task: "ppc-review", who: 1, days: 7, hour: 13, text: "Husk at tage højde for sæsonen i budgettet." },
    { task: "ppc-review", who: 0, days: 3, hour: 10, text: "Brand Search ser sund ud — non-brand skal trimmes 12 %." },
    { task: "social-creative", who: 2, days: 8, hour: 12, text: "Kunden har godkendt creatives; afventer assets fra dem." },
    { task: "social-creative", who: 2, days: 1, hour: 17, text: "Blokeret: mangler stadig produktbilleder i høj opløsning." },
    { task: "pmax", who: 1, days: 11, hour: 14, text: "Feed-mapping startet — mangler GTIN på ~20 SKU'er." },
    { task: "report", who: 0, days: 9, hour: 11, text: "Udkast klar til intern review." },
    { task: "report", who: 1, days: 8, hour: 14, text: "Godkendt — send til Maja." },
  ];
  for (const c of commentSpecs) {
    const m = member(c.who);
    const task = taskByKey[c.task];
    if (!task) continue;
    const at = daysAgo(c.days, c.hour);
    await TaskComment.create({
      ...TEST,
      taskId: task._id,
      clientId: client._id,
      authorMemberKey: String(m.key),
      authorMemberId: m._id,
      bodyHtml: `<p>${c.text}</p>`,
      bodyText: c.text,
      createdAt: at,
      updatedAt: at,
    });
  }

  // ── Tidsregistreringer koblet til opgaveforløbet ────────────────────────
  /** @type {Array<{ taskKey: string; who: number; mins: number; days: number; hour: number; desc: string; source?: 'manual' | 'timer'; billable?: boolean }>} */
  const timeSpecs = [
    { taskKey: "kickoff", who: 1, mins: 90, days: 28, hour: 13, desc: "Kick-off møde med Maja + intern debrief", source: "timer" },
    { taskKey: "kickoff", who: 0, mins: 30, days: 28, hour: 15, desc: "Opfølgning: mål i CRM" },
    { taskKey: "old", who: 2, mins: 30, days: 22, hour: 10, desc: "Setup af A/B-varianter (før pause)" },
    { taskKey: "audit", who: 0, mins: 120, days: 20, hour: 9, desc: "Første crawl + sitemap-tjek", source: "timer" },
    { taskKey: "audit", who: 0, mins: 90, days: 18, hour: 13, desc: "Canonicals og redirect-map" },
    { taskKey: "audit", who: 0, mins: 150, days: 12, hour: 9, desc: "Core Web Vitals-analyse", source: "timer" },
    { taskKey: "audit", who: 0, mins: 75, days: 5, hour: 10, desc: "Delopgave: crawl-resultater gennemgået" },
    { taskKey: "audit", who: 0, mins: 60, days: 2, hour: 14, desc: "Udkast til anbefalinger" },
    { taskKey: "pmax", who: 1, mins: 45, days: 11, hour: 11, desc: "Feed-mapping kickstart" },
    { taskKey: "ppc-review", who: 1, mins: 120, days: 8, hour: 9, desc: "Search-kampagner: brand vs non-brand", source: "timer" },
    { taskKey: "ppc-review", who: 1, mins: 90, days: 4, hour: 14, desc: "Budgetsimulering til udsalg" },
    { taskKey: "ppc-review", who: 1, mins: 45, days: 1, hour: 11, desc: "Intern review-kommentarer" },
    { taskKey: "social-creative", who: 2, mins: 60, days: 9, hour: 10, desc: "Creative brief v2" },
    { taskKey: "social-creative", who: 2, mins: 45, days: 3, hour: 15, desc: "Afventer assets — status til CS" },
    { taskKey: "report", who: 0, mins: 90, days: 10, hour: 9, desc: "Datatræk + slides", source: "timer" },
    { taskKey: "report", who: 0, mins: 75, days: 8, hour: 10, desc: "Færdiggør månedsrapport" },
    { taskKey: "internal", who: 1, mins: 30, days: 2, hour: 8, desc: "Opdater tags og Drive-link", billable: false },
    { taskKey: "kw", who: 0, mins: 30, days: 1, hour: 16, desc: "Scope for søgeordsanalyse" },
  ];
  const entries = timeSpecs.map((e) => {
    const t = TASKS.find((x) => x.key === e.taskKey) ?? TASKS[0];
    const m = member(e.who);
    const task = taskByKey[e.taskKey];
    const workedAt = daysAgo(e.days, e.hour);
    return {
      ...TEST,
      memberKey: String(m.key),
      teamMemberId: m._id,
      clientId: client._id,
      clientSlug: client.slug,
      departmentKey: t.dept,
      departmentId: deptDoc(t.dept)?._id,
      taskId: task?._id,
      durationMinutes: e.mins,
      description: e.desc,
      workedAt,
      billable: e.billable !== false && t.billable !== false,
      source: e.source === "timer" ? "timer" : "manual",
      timerStartedAt: e.source === "timer" ? new Date(workedAt.getTime() - e.mins * 60000) : undefined,
      createdAt: workedAt,
      updatedAt: workedAt,
    };
  });
  // Ekstra historik i forrige måned
  for (let i = 0; i < 8; i += 1) {
    const t = TASKS[i % 4];
    const m = member(t.who);
    const workedAt = daysAgo(32 + i * 3, 10 + (i % 4));
    entries.push({
      ...TEST,
      memberKey: String(m.key),
      teamMemberId: m._id,
      clientId: client._id,
      clientSlug: client.slug,
      departmentKey: t.dept,
      departmentId: deptDoc(t.dept)?._id,
      taskId: taskByKey[t.key]?._id,
      durationMinutes: [60, 90, 45, 120][i % 4],
      description: `${t.title} — løbende arbejde`,
      workedAt,
      billable: t.billable !== false,
      source: "manual",
      createdAt: workedAt,
      updatedAt: workedAt,
    });
  }
  await TimeEntry.insertMany(entries);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const thisMonthMinutes = entries
    .filter((e) => e.workedAt >= monthStart)
    .reduce((s, e) => s + e.durationMinutes, 0);
  await Client.updateOne(
    { _id: client._id },
    { $set: { hoursThisMonth: Math.round((thisMonthMinutes / 60) * 100) / 100 } },
  );

  // ── NPS og noter (kontaktpunkter i forløbet) ────────────────────────────
  await NpsResponse.create(
    [
      { score: 9, days: 20, comment: "Fantastisk samarbejde og tydelig rapportering." },
      { score: 8, days: 110, comment: "Godt, men vi vil gerne se flere proaktive forslag." },
      { score: 10, days: 200, comment: "" },
      { score: 7, days: 300, comment: "Svartider kunne være hurtigere." },
    ].map((r) => ({
      ...TEST,
      clientId: client._id,
      clientSlug: client.slug,
      contactEmail: "maja@testkunde.example",
      score: r.score,
      sentAt: daysAgo(r.days + 2),
      respondedAt: daysAgo(r.days),
      comment: r.comment || undefined,
      createdAt: daysAgo(r.days),
      updatedAt: daysAgo(r.days),
    })),
  );

  await Note.create(
    [
      {
        type: "note",
        body: "Faktureres den 1. i måneden. Kontakt til regnskab: regnskab@testkunde.example",
        days: 40,
        hour: 9,
        who: 0,
      },
      {
        type: "meeting",
        body: "Kick-off: aftalt KPI'er (ROAS ≥ 4, organisk +12 % YoY) og ugentlig status mail.",
        days: 28,
        hour: 14,
        who: 1,
        taskKey: "kickoff",
      },
      {
        type: "meeting",
        body: "Kvartalsmøde: aftalt fokus på ROAS og nye produktkategorier. Paid Social tillæg drøftet.",
        days: 14,
        hour: 13,
        who: 0,
      },
      {
        type: "call",
        body: "Maja ringede om budget til udsalg — midlertidig PPC-opskrivning aftalt.",
        days: 6,
        hour: 11,
        who: 1,
        taskKey: "ppc-review",
      },
      {
        type: "alert",
        body: "Kunden nævnte at de overvejer at konkurrenceudsætte SEO ved årsskiftet.",
        days: 3,
        hour: 16,
        who: 0,
      },
      {
        type: "call",
        body: "Kort opfølgning: assets til social creatives stadig mangler — Maja eskalerer internt.",
        days: 1,
        hour: 10,
        who: 2,
        taskKey: "social-creative",
      },
      {
        type: "note",
        body: "Efter månedsrapport: Maja ønsker mere fokus på non-brand Search næste måned.",
        days: 7,
        hour: 17,
        who: 0,
        taskKey: "report",
      },
    ].map((n) => {
      const author = member(n.who);
      const at = daysAgo(n.days, n.hour);
      return {
        clientId: client._id,
        clientSlug: client.slug,
        authorMemberKey: String(author.key),
        authorId: author._id,
        authorName: String(author.name ?? ""),
        type: n.type,
        source: "seed",
        body: n.body,
        occurredAt: at,
        taskId: n.taskKey && taskByKey[n.taskKey] ? taskByKey[n.taskKey]._id : undefined,
        createdAt: at,
        updatedAt: at,
      };
    }),
  );

  // Testkladde til dbr@searchmind.dk (kopieret Claude-møde, nyt navn) til action-point → opgaver
  const draftAuthor = await User.findOne({ email: "dbr@searchmind.dk" }).select("_id").lean();
  if (draftAuthor?._id) {
    const externalId = "test-kladde-1337-crm-demo/notes-demo-001";
    const title = "Test: 1337 CRM action points";
    const body = `[Claude Meetings: ${externalId}]
Møde: ${title}
Dato: 2026-12-02
Kilde: Claude Meetings, genereret af Claude. Gennemse før brug.

Resumé
Teamet gennemgik Searchminds nye 1337 OS/CRM: mødenoter der fører til opgaver, fjernelse af timebudgetter, margenberegning og kontraktsigneringsflow, op til et planlagt skift fra ClickUp før jul.

Beslutninger
- Agency Pulse bliver kun for admins.
- Budget pr. måned pr. service fjernes fra kundesider.
- Kundebeløb kan kun ændres via en underskrevet kontrakt.
- Estimater dækker både åbne og lukkede opgaver.
- CRM'et forbliver datalaget, agenter placeres i en separat harness.
- Salg og leads integreres i samme system i Q1.
- Intet nyt værktøj indføres uden en MCP.

Action items
- Fix margenberegningen og undersøg hvordan den beregnes (ejer: Drilon Braha, deadline: ikke angivet)
- Gør budget og tidsforbrug horisontalt og tilføj aktivitetslog (ejer: Drilon Braha, deadline: ikke angivet)
- Tilføj pop-overs med forklaring af beregninger og tid pr. service (ejer: Drilon Braha, deadline: ikke angivet)
- Flyt "om kunden" over kontraktsektionen (ejer: Drilon Braha, deadline: ikke angivet)
- Erstat redigering af beløb med en kontraktændringsknap (ejer: Drilon Braha, deadline: ikke angivet)
- Tilføj tidsstemplet log for aktivitet på kontraktlink (ejer: Drilon Braha, deadline: ikke angivet)
- Tilføj notefelt til særlige kontraktvilkår (ejer: Drilon Braha, deadline: ikke angivet)
- Opdater statussiden og del den efter mødet (ejer: Drilon Braha, deadline: ikke angivet)
- Vis det færdige kontraktflow til teamet (ejer: Drilon Braha, deadline: ikke angivet)
- Send eksempelkontrakter til Drilon Braha (ejer: Martin Hansen, deadline: ikke angivet)
- Book en halv time fredag til gennemgang af GetAccept med Drilon Braha (ejer: Martin Hansen, deadline: ikke angivet)
`;
    await MeetingDraft.findOneAndUpdate(
      { authorUserId: draftAuthor._id, externalId },
      {
        $set: {
          source: "claude_meetings",
          clientId: client._id,
          suggestedClientId: client._id,
          matchConfidence: "high",
          matchReason: "Testkladde til Testkunde ApS (kopieret fra Claude-møde, nyt navn)",
          title,
          meetingDate: new Date("2026-12-02T13:00:00.000Z"),
          body,
          status: "draft",
          isTest: true,
          publishedNoteId: null,
          publishedAt: null,
          publishedBy: null,
          discardedAt: null,
        },
        $setOnInsert: {
          authorUserId: draftAuthor._id,
          externalId,
        },
      },
      { upsert: true },
    );
  }

  // Kontakt-tidslinje: Sofie tilføjet undervejs
  await Contact.updateOne(
    { clientId: client._id, email: "sofie@testkunde.example" },
    { $set: { createdAt: daysAgo(15, 12), updatedAt: daysAgo(15, 12) } },
  );
  await Contact.updateOne(
    { clientId: client._id, email: "maja@testkunde.example" },
    { $set: { createdAt: daysAgo(400, 10), updatedAt: daysAgo(6, 11), lastContactedAt: daysAgo(6, 11) } },
  );
  await Contact.updateOne(
    { clientId: client._id, email: "peter@testkunde.example" },
    { $set: { createdAt: daysAgo(400, 10), updatedAt: daysAgo(40, 9) } },
  );

  return { ok: true, status: await getTestCustomerStatus() };
}
