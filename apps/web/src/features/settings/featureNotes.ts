export interface FeatureNote {
  version: string;
  title: string;
  status: 'current' | 'released' | 'retroactive';
  notes: string[];
}

// Curated product history for the About panel. Keep this list and CHANGELOG.md in sync
// when shipping a new feature line; do not duplicate raw commit history here.
export const FEATURE_NOTES: FeatureNote[] = [
  {
    version: '1.0.3.0',
    title: 'Visual duplicate detection',
    status: 'current',
    notes: [
      'Server-side perceptual hash (dHash64) on every image with indexed near-match lookup.',
      'Blocks duplicate photos before AI extraction; near matches require an explicit override.',
      'Idempotent pHash backfill command and maintenance runbook.',
      'Vouchers ledger: date-grouped rows, count-only header, and one filter panel with a searchable supplier picker and from/to date range.',
      'Voucher detail and review use a fluid, container-aware editorial layout; the uploaded receipt anchors the workspace with upload date and size.',
      'App-wide warm ink-and-paper theme with fluid layout, shared cards/inputs, editorial Dashboard summary and a System/Light/Dark theme switch.',
      'Bulk scan keeps progress and Review in a sticky bar; Drafts opens at the top; approve confirmations are green, reject/delete red.',
      'Draft rows show a lazy receipt thumbnail with hover/tap preview; thumbnails are served small and cached.',
    ],
  },
  {
    version: '1.0.2.10',
    title: 'Dashboard pagination',
    status: 'retroactive',
    notes: [
      'Latest 25 confirmed vouchers load first with server-side Previous/Next pages.',
      'Rows-per-page control (1–100) sits beside search; search and summary are range-wide.',
      'Confirmed table uses compact linked rows, hover states and a bordered surface.',
      'Voucher review surfaces decluttered: no empty confidence card, bulk toolbar only for 2+ drafts.',
      'Voucher actions normalized to 44px targets without stretched action rows.',
    ],
  },
  {
    version: '1.0.2.9',
    title: 'Confidence, bulk review and batch cleanup',
    status: 'retroactive',
    notes: [
      'Calibrated per-field AI extraction confidence on voucher meta, review/detail and list.',
      'Approve all / Reject all for filtered drafts with partial-failure reporting.',
      'Remove all issues from batch results so only processed drafts reach review.',
    ],
  },
  {
    version: '1.0.2.8',
    title: 'Unified search',
    status: 'released',
    notes: [
      'Dashboard and Vouchers search supplier, voucher number and date with a 2-character minimum.',
      'Dashboard summary follows the active search.',
    ],
  },
  {
    version: '1.0.2.7',
    title: 'Reviewer workspace',
    status: 'released',
    notes: [
      'Receipt always visible while reviewing: side panel on wide screens, prominent card on phones.',
      'Field overflow fixes and flat Dashboard/Settings/Capture layouts.',
    ],
  },
  {
    version: '1.0.2.6',
    title: 'Supplier-scoped duplicates + ledger',
    status: 'released',
    notes: [
      'Duplicate identity is supplier + voucher number + date; cross-date warning removed.',
      'Visual duplicate check later upgraded to 256-bit dHash with band lookup (recorded retroactively).',
      'Flat item/deduction ledger with compact totals.',
    ],
  },
  {
    version: '1.0.2.5',
    title: 'Unlabeled deductions + voucher UX refresh',
    status: 'released',
    notes: [
      'Unlabeled deduction rows are normal and render as Unlabeled.',
      'Voucher list/detail/review refreshed with shared UI tokens and primitives.',
    ],
  },
  {
    version: '1.0.2.4',
    title: 'Mobile summary overflow fix',
    status: 'released',
    notes: ['Dashboard KPI values stay inside cards at narrow widths.'],
  },
  {
    version: '1.0.2.3',
    title: 'App-wide UI/UX polish',
    status: 'released',
    notes: ['Anchored bottom nav, route titles, responsive dashboard, styled settings/capture and focus states.'],
  },
  {
    version: '1.0.2.2',
    title: 'Supplier-first review + receipt preview',
    status: 'released',
    notes: ['Supplier is emphasized in review/detail; original receipt hover/tap preview.'],
  },
  {
    version: '1.0.2.1',
    title: 'Upload persistence fix',
    status: 'released',
    notes: ['Uploads survive redeploys via the testbox volume; missing images degrade to 404/placeholder.'],
  },
  {
    version: '1.0.2.0',
    title: 'Draft actions',
    status: 'released',
    notes: ['One-tap draft Approve/Reject plus Review from the Vouchers list.'],
  },
  {
    version: '1.0.1.3',
    title: 'Supplier module (internal insights)',
    status: 'retroactive',
    notes: [
      'Supplier module v0.1.0.0: suppliers list, dashboard, editable profile/details and receipt insights.',
      'Reuses voucher summary/list data with lightweight SVG charts; no portal or new capture flow in this sample.',
      'Module version 0.1.0; product VERSION/tags unchanged.',
      'Supplier list mirrors the voucher ledger: status segment, letter groups, monograms and net-income rows.',
      'Supplier dashboard is income-first; insights charts add year/month axes, hover/tap values, date brush and zoom.',
    ],
  },
  {
    version: '1.0.1.2',
    title: 'ERP settings + configurable upload cap',
    status: 'retroactive',
    notes: [
      'ERP-style General/Vouchers/Modules/System/About settings with per-section saves.',
      'Max receipts per upload configurable 1–100 (default 25).',
    ],
  },
  {
    version: '1.0.1.1',
    title: 'Global search toggle',
    status: 'retroactive',
    notes: ['Owner can disable in-app search; enabled by default.'],
  },
  {
    version: '1.0.1.0',
    title: 'Bulk receipt scanning',
    status: 'released',
    notes: ['Single/bulk scan with progress, retries, duplicate links, offline pause and manual fallback.'],
  },
  {
    version: '1.0.0.0',
    title: 'Foundation release',
    status: 'released',
    notes: ['Kernel, vouchers domain/API, Gemini extraction, mobile PWA, E2E and testbox packaging.'],
  },
];

export function statusLabel(status: FeatureNote['status']): string {
  if (status === 'current') return 'Current';
  if (status === 'retroactive') return 'Retroactive';
  return 'Released';
}
