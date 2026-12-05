# Phase 4A — Cross-site App registry (draft contract)

Decentralized Creation / Hierarchical Management. DX is the management plane, not a replacement for source ownership.

## Existing storage (unchanged)
- DX: dx04_settings/apps, items array; Superuser edits.
- LF: existing global app list and per-user desktop overrides; owner-specific placement stays local.
- YA/SR: system_config/home_apps in each site's existing Firebase context; shared home-apps module, Superuser edits.

## Additive contract
Registry identity = ownerSite + ':' + encoded owner scope + ':' + encoded local ID. Scope is a stable opaque source identifier, not an email; shared site catalog may use global. Never identify by name or URL. Canonical owner URL resolves relative links against the owning site. Existing objects, positions, entry menus and icons stay in their original stores. The pure helper only describes compatible single-link records; menu-only records need a later adapter and are not silently discarded.

Proposed central records (not deployed): app_registry/{encoded key}, app_publications/{encoded key + target}. Registry is metadata, publication is a separate destination record. Status pending → active → revoked; no implicit active grants. Duplicate requests must be idempotent, and updates/revocations must be audited and authorized on the server. Source deletion and recipient removal must not delete unrelated source apps or personal layout data.

## Authorization boundary
Publishing a shortcut does not grant access to the underlying application, Firebase documents or accounts. No browser-provided role is authoritative. A trusted backend must verify identity and source/destination authority; DX Superuser administration and destination approval policy must be explicitly configured. Default deny, including missing or unverified roles. Do not expose private app metadata via a public registry. No Firestore rules, database collections, migration, or UI are changed in 4A.

## Next phases
4B: review actual Firestore rules and identity boundaries across projects; implement authenticated API and DX publish UI behind a feature flag.
4C: recipient acceptance/visibility adapter, preserve site-local data and user choices.
4D: end-to-end tests including revoked grants, unauthorized writes, duplicates, stale updates and source deletion. Rollback disables feature flag, no destructive migration.

Test: node --test tests/platform/app-registry.test.cjs


## Phase 4B-1 — Server publication service (not deployed)
The isolated server-only domain service accepts a DX catalog local ID and destination LF/YA/SR. Feature disabled by default. It rejects missing dependencies, unverified identities and non-superusers, reads metadata from the authoritative DX catalog rather than the browser, and creates only a pending publication. The repository adapter must implement atomic create-or-return with a unique key; test doubles verify the contract, not database concurrency. The initial pilot deliberately excludes LF personal apps and other source catalogs. 
Repository review: DX, LF, YA and SR have distinct existing rule scopes. DX app catalog is publicly readable and has a restricted existing schema; do not store private cross-site metadata there. Live Firebase rules/project settings have not been verified. Before enabling: configure server-side Firebase token verification with project/audience/issuer/signature/expiry and verified email, enforce DX bootstrap Superuser policy from trusted configuration, wire an atomic private store and audit fields, and test destination approval policy. No live route, secrets, Firestore rules or client UI added in this change. Do not expose this service directly as a browser script. 

## Phase 4B-2a — Private storage pilot
Proposed dedicated Cloudflare D1 binding PLATFORM_DB, not an existing public Firestore document. This is a design decision to avoid widening existing Firebase rules or adding service-account secrets. SQL primary key and transactional insert-or-select preserve existing pending/active/revoked records. SQLite-backed tests exercise the actual schema and SQL through a D1-shaped adapter, not the deployed D1 runtime. No binding, database, worker route or feature flag has been enabled. Before deployment, finish authenticated worker route and verify D1 preview; only then request binding and migration setup if approved.
