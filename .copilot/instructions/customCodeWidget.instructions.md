---
description: Create a customCode Widget JavaScript code for the noCode Interface of the StackGuardian.io Platform
applyTo: '**/*.js,**/ui.json,**/form.json,**/sgnocodejson/**'
---

# StackGuardian noCode CustomCodeWidget — Coding Guidelines

> **Official docs:** https://docs.stackguardian.io/docs/develop/library/nocode_template_builder-bk190326/#8-customcode-widget

## Overview

The SG noCode Form Builder supports a custom component types:

- **Custom Code Widget** — attaches custom JavaScript logic to form fields (this document)

CustomCodeWidgets are JavaScript code snippets that run inside the StackGuardian noCode form engine
in a **Node.js v20** backend runtime (not the browser).
They dynamically populate dropdowns, toggle field visibility, and cascade form selections by calling
external APIs (typically Azure REST APIs) and returning modified JSON Schema / UI Schema objects.

> **CustomCode vs CustomCodeFrontend:** The `CustomCode` widget (this document) runs server-side in
> Node.js v20 and has access to cloud connectors and the `SDK` object. The `CustomCodeFrontend`
> widget runs in the user's browser and is intended for StackGuardian API calls using the user's JWT
> token — **not** for cloud provider calls (Azure/AWS/GCP).

The generated `.js` files live in `sgnocodejson/` and are embedded (escaped) into the `ui.json`
file under the `apiSchema.handler` property of a field.

> **Custom Code Alert:** When a form contains a Custom Code Widget, the Form Builder shows an
> acknowledgment alert. Users must select *Acknowledge Custom Code* before they can interact
> with the form. They can inspect the code beforehand via the widget settings.

---

## Runtime Context — `sg_context`

Every widget receives a global **`sg_context`** object. Never import or require anything — `fetch`
and `SDK` are available globally.

### Key Properties

| Path | Type | Description |
|------|------|-------------|
| `sg_context.triggerInfo.triggerType` | `string` | One of `"onLoadItems"`, `"onSelection"`, `"onDependencyChange"` |
| `sg_context.triggerInfo.valueSelected` | `string` | The value the user just selected (only on `onSelection`) |
| `sg_context.triggerInfo.fieldinfo.name` | `string` | The schema property name of the current field |
| `sg_context.triggerInfo.fieldinfo.id` | `string` | A unique DOM-level field id |
| `sg_context.formData` | `object` | Current form data as JSON (all fields) |
| `sg_context.jsonSchema` | `object` | The full JSON Schema of the form |
| `sg_context.uiSchema` | `object` | The full UI Schema of the form |
| `sg_context.token` | `string` | User's ID token (JWT) — authenticate against SG API or secured endpoints |
| `sg_context.formSource` | `string` | Context the form is rendered in (see `formSource` section below) |

### `viewContext` (per official docs)

Contextual identifiers for the current form:

| Property | Description |
|----------|-------------|
| `viewContext.org` | Organization name |
| `viewContext.wfgrp` | Workflow group name |
| `viewContext.stack` | Stack name |
| `viewContext.wf` | Workflow name |
| `viewContext.template` | Template name |
| `viewContext.templateType` | Template type |
| `viewContext.currentDeploymentPlatformConfig` | Selected cloud connector (array) |

### `user`

| Property | Description |
|----------|-------------|
| `user.email` | Current user's email |
| `user.role` | Current user's role |

### `formSource`

Indicates the context in which the form is rendered. Use to conditionally show fields or change defaults:

| Value | Description |
|-------|-------------|
| `WORKFLOW_CREATE` | User is creating a new workflow |
| `WORKFLOW_UPDATE` | User is updating an existing workflow |
| `TEMPLATE_CREATE` | User is creating a new template |
| `TEMPLATE_UPDATE` | User is updating an existing template |
| `POLICY_UPDATE` | User is updating a policy |

```js
const isUpdate = sg_context?.formSource === 'WORKFLOW_UPDATE';
```

### `deploymentPlatformConfig` — Cloud Connector Credentials

The `currentDeploymentPlatformConfig` array (on `viewContext`) exposes the selected cloud connector:

**Azure (OIDC / Static)**

```js
const cfg = sg_context?.viewContext?.currentDeploymentPlatformConfig[0]?.config;
const subscriptionId = cfg?.armSubscriptionId;
const accessToken    = cfg?.azureAccessToken;  // OIDC token
// Static auth fields also available: cfg.armClientId, cfg.armClientSecret, cfg.armTenantId
```

| Property | Description |
|----------|-------------|
| `armSubscriptionId` | Azure subscription ID |
| `armTenantId` | Azure tenant ID |
| `armClientId` | Service principal client ID (static auth) |
| `armClientSecret` | Service principal secret (static auth) |
| `azureAccessToken` | OIDC access token |

**AWS**

```js
const cfg = sg_context?.viewContext?.currentDeploymentPlatformConfig[0]?.config;
const region          = cfg?.awsDefaultRegion;
const accessKeyId     = cfg?.awsAccessKeyId;
const secretAccessKey = cfg?.awsSecretAccessKey;
```

| Property | Description |
|----------|-------------|
| `awsDefaultRegion` | AWS region |
| `awsAccessKeyId` | AWS access key ID |
| `awsSecretAccessKey` | AWS secret access key |

---

## `SDK` Object — Pre-loaded Cloud SDKs

The `SDK` global object gives access to the following cloud SDKs **without** any `require()`/`import`:

| SDK | Namespace |
|-----|-----------|
| `@azure/identity` | `SDK['@azure/identity']` |
| `@azure/arm-resources` | `SDK['@azure/arm-resources']` |
| `@aws-sdk/client-ec2` | `SDK['@aws-sdk/client-ec2']` |
| `@aws-sdk/client-ssm` | `SDK['@aws-sdk/client-ssm']` |

For most Azure REST use cases, direct `fetch` with an OIDC `accessToken` is simpler and preferred.
Use `SDK` when you need SDK-level abstractions (e.g., `DefaultAzureCredential`, EC2 client).

---

## Required Return Shape

Every code path **must** return an object with this shape:

```js
return {
  jsonSchema: <object>,   // modified or original JSON Schema
  uiSchema:   <object>,   // modified or original UI Schema
  formData:    <object>    // (optional) only needed when setting/clearing field values
};
```

---

## Canonical Widget Skeleton

Use this template when creating a new CustomCodeWidget:

```js
// <Title> Custom Code Widget
// <One-line description of what this widget does>

const triggerType = sg_context?.triggerInfo?.triggerType;

// ── Azure credentials ──────────────────────────────────────────────
const subscriptionId = sg_context?.viewContext?.currentDeploymentPlatformConfig[0]?.config?.armSubscriptionId;
const accessToken    = sg_context?.viewContext?.currentDeploymentPlatformConfig[0]?.config?.azureAccessToken;

if (!subscriptionId) {
  throw new Error("Missing Azure subscription ID. Please ensure ARM credentials are configured in deployment platform.");
}
if (!accessToken) {
  throw new Error("Missing Azure access token. Please ensure OIDC is configured in deployment platform.");
}

// ── Handle onSelection ─────────────────────────────────────────────
if (triggerType === "onSelection") {
  const valueSelected = sg_context?.triggerInfo?.valueSelected;
  let formData = sg_context?.formData || {};
  formData["<FIELD_NAME>"] = valueSelected;

  return {
    jsonSchema: sg_context.jsonSchema,
    uiSchema:   sg_context.uiSchema,
    formData
  };
}

// ── Handle onLoadItems (default) ───────────────────────────────────
const headers = {
  Authorization: `Bearer ${accessToken}`,
  Accept: "application/json"
};

const res = await fetch(`<AZURE_REST_API_URL>`, { headers });

if (!res.ok) {
  throw new Error(`Failed to fetch <RESOURCE>: ${res.status} ${res.statusText}`);
}

const json = await res.json();

if (!json?.value || json.value.length === 0) {
  throw new Error("No <RESOURCE> found.");
}

// Build enum values and human-readable labels
const enumValues = json.value.map(item => item.<PROPERTY>).sort();
const enumLabels = enumValues.map(val => val); // customize labels as needed

let modifiedJsonSchema = sg_context?.jsonSchema;
modifiedJsonSchema.properties['<FIELD_NAME>'] = {
  ...modifiedJsonSchema.properties['<FIELD_NAME>'],
  enum:      enumValues,
  enumNames: enumLabels
};

return {
  jsonSchema: modifiedJsonSchema,
  uiSchema:   sg_context?.uiSchema
};
```

---

## StackGuardian REST API

When a widget needs to call the **StackGuardian platform API** (e.g., to list workflows, fetch
outputs, chain runs, or read stack state), consult the full API specification: [SG-api.json](../../SG-api.json)

### Base URLs

| Region | Base URL |
|--------|----------|
| EU | `https://api.app.stackguardian.io/api/v1/` |
| US | `https://api.us.stackguardian.io/api/v1/` |

### Authentication

SG API calls require an API key header:

```js
const sgHeaders = {
  "Authorization": `apikey ${YOUR_SG_API_KEY}`,
  "Content-Type": "application/json"
};
```

> **Note:** The SG API key is separate from `azureAccessToken`. Store it as a StackGuardian
> Secret and reference it via `sg_context` or form data — never hardcode it.

### Commonly Used Endpoints

| Resource | Method | Path |
|----------|--------|------|
| List workflows | GET | `/orgs/{org}/wfgrps/{wfGrp}/wfs/listall/` |
| Get workflow outputs | GET | `/orgs/{org}/wfgrps/{wfGrp}/wfs/{wf}/outputs/` |
| List stacks | GET | `/orgs/{org}/wfgrps/{wfGrp}/stacks/listall/` |
| Get stack outputs | GET | `/orgs/{org}/wfgrps/{wfGrp}/stacks/{stack}/outputs/` |
| List workflow runs | GET | `/orgs/{org}/wfgrps/{wfGrp}/wfs/{wf}/wfruns/listall/` |

Use `sg_context.viewContext` to populate `{org}`, `{wfGrp}`, `{stack}`, and `{wf}` path parameters
without hardcoding:

```js
const org    = sg_context?.viewContext?.org;
const wfGrp  = sg_context?.viewContext?.wfgrp;
const wf     = sg_context?.viewContext?.wf;
```

---

## Example Widgets

See the [`examples/`](../../examples/) folder for reference implementations:

| File | Description |
|------|-------------|
| [`customCode_backup_policy_name.js`](../../examples/customCode_backup_policy_name.js) | Multi-step vault lookup + backup policy dropdown |
| [`customCode_subnet_id.js`](../../examples/customCode_subnet_id.js) | Multi-level subnet ID dropdown with dynamic field name support |

---

## Trigger Types

| Trigger | When it fires | Applicable `fieldType` | Typical action |
|---------|--------------|------------------------|----------------|
| `onLoadItems` | Widget renders / dropdown opens | `select`, `multiselect` | Fetch data from API, populate `enum` / `enumNames` on the field |
| `onSelection` | User selects a value (dropdown) or **leaves the field** (string — behaves like `onblur`) | `select`, `multiselect`, `string` | Store value in `formData`, optionally cascade to dependent fields |
| `onDependencyChange` | A field listed in `dependencies` changes | any | Re-fetch data based on new dependency value |

> **`onSelection` for `string` fields:** This trigger fires like an `onblur` event — it activates
> when the user clicks away from or leaves the field, **not** when the user types.

---

## ui.json Integration

In `ui.json`, a CustomCodeWidget field looks like this:

```jsonc
"<field_name>": {
  "ui:widget": "CustomCodeWidget",
  "fieldType": "select",                 // "select" for dropdowns
  "apiSchema": {
    "triggerType": ["onLoadItems"],       // array of trigger types
    // optional: "dependencies": ["other_field"],
    "handler": "<escaped JS code>"        // the full widget code as a single escaped string
  }
}
```

### Embedding rules
- The `.js` file is the **source of truth**; the `handler` string in `ui.json` is derived from it.
- Use `\r\n` for line breaks and escape inner quotes when embedding.
- Keep the standalone `.js` file readable (no escaping) in `sgnocodejson/`.

---

## Dynamic Field Injection (Advanced)

A widget can add/remove fields at runtime by modifying `jsonSchema.properties` and `uiSchema`:

```js
// Add a field dynamically
updatedJsonSchema.properties.new_field = {
  type: "string",
  title: "Dynamic Field"
};
updatedUiSchema.new_field = {
  "ui:widget": "CustomCodeWidget",
  "fieldType": "select",
  "apiSchema": { ... }
};

// Maintain ui:order
if (!updatedUiSchema["ui:order"].includes("new_field")) {
  updatedUiSchema["ui:order"].push("new_field");
}
```

When removing a dynamically added field, destructure it out and filter `ui:order`.

---

## Coding Rules

1. **Always use optional chaining** (`?.`) when accessing `sg_context` properties.
2. **Always validate credentials** (`subscriptionId`, `accessToken`) before making API calls.
3. **Always check `res.ok`** after every `fetch` and throw a descriptive error on failure.
4. **Always check for empty results** (`json.value.length === 0`) and throw a user-friendly error.
5. **Never use `require()` or `import`** — only `fetch` and standard JS built-ins are available.
6. **Never mutate `sg_context` directly** — clone/spread into local variables before modifying.
7. **Sort enum values** alphabetically for consistent UX.
8. **Provide `enumNames`** alongside `enum` for human-readable dropdown labels.
9. **Use descriptive error messages** that guide the user toward resolution (e.g., "Please ensure OIDC is configured").
10. **Handle all declared trigger types** — if `triggerType` includes `onSelection`, the code must handle it.

---

## File Naming Convention

```
sgnocodejson/customCode_<fieldName>.js
```

Examples: `customCode_subnetID.js`, `customCode_backup_policies.js`

---

## Referencing Fields in Nested / Generic Contexts

When a widget is used inside an `additionalProperties` block (e.g., inside `network_interfaces`),
use the dynamic field name from `sg_context.triggerInfo.fieldinfo.name` instead of a hardcoded
property key:

```js
const fieldName = sg_context?.triggerInfo?.fieldinfo?.name;

// onSelection
formData[fieldName] = valueSelected;

// onLoadItems
modifiedJsonSchema.properties[fieldName] = {
  ...modifiedJsonSchema.properties[fieldName],
  enum: values,
  enumNames: labels
};
```

---

## Testing Checklist

Use the Form Builder's **Test Mode** (*Show Preview*) to validate widgets interactively before deployment.
In Test Mode the Fields Palette is replaced with a Form Data panel where you can enter values,
evaluate conditional logic in real time, and verify custom widget behavior.

Before embedding into `ui.json`:
- [ ] Widget handles `onLoadItems` — dropdown populates correctly
- [ ] Widget handles `onSelection` — value is stored in `formData`
- [ ] Widget handles `onDependencyChange` (if declared) — re-fetches on dependency change
- [ ] Missing credentials throw clear errors
- [ ] Empty API results throw clear errors
- [ ] HTTP errors are caught and surfaced
- [ ] `enum` and `enumNames` arrays are equal length
- [ ] Return object always contains `jsonSchema` and `uiSchema`
