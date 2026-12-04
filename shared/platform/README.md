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
