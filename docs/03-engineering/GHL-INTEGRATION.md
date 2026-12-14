> **Historical design material.** Use the [current route contract](API-SPEC.md) and [supported settings](../04-ops/ENV-VARS.md) before changing an integration. The proposals here do not establish live delivery or provider support.

# GoHighLevel Integration

## Purpose

Upsert contacts, apply tags/fields based on score outputs, and trigger GHL workflows.

## Inputs

- email (required)
- name (optional)
- template_id, template_version
- overall_band
- primary_constraint

## Actions

- Create/update contact
- Apply tags
- Optionally create opportunity
- Trigger workflow/automation

## Failure handling

- If GHL call fails, report still renders.
- Log failure and retry asynchronously.
