// Azure VM Image Gallery — Image Versions Dropdown Custom Code Widget
// Fetches the latest image version for each image definition in the Compute Gallery.

const triggerType = sg_context?.triggerInfo?.triggerType;

// ── Defaults (override with form data or subscription context if needed) ────────
const subscriptionId    = "476bbd4e-8cdd-48fc-9fc4-479aaabfaee0";
const galleryName       = "sig_central_prod_gwc_001";
const resourceGroupName = "rg-imagegallery-prod-gwc-central-001";

// ── Azure credentials ──────────────────────────────────────────────────────────
const accessToken = sg_context?.viewContext?.currentDeploymentPlatformConfig[0]?.config?.azureAccessToken;

if (!accessToken) {
  throw new Error("Missing Azure access token. Please ensure OIDC is configured in deployment platform.");
}

// ── Handle onSelection ─────────────────────────────────────────────────────────
if (triggerType === "onSelection") {
  const valueSelected = sg_context?.triggerInfo?.valueSelected;
  let formData = sg_context?.formData || {};
  formData["source_image_id"] = valueSelected;

  return {
    jsonSchema: sg_context.jsonSchema,
    uiSchema:   sg_context.uiSchema,
    formData
  };
}

const headers = {
  Authorization: `Bearer ${accessToken}`,
  Accept: "application/json"
};

// ── Handle onLoadItems ─────────────────────────────────────────────────────────

// Read OS filter from form data — expected values: "Windows", "Linux", or empty/undefined for all
const osFilter = "Windows";

// Step 1: List all image definitions in the gallery
const definitionsRes = await fetch(
  `https://management.azure.com/subscriptions/${subscriptionId}/resourceGroups/${resourceGroupName}/providers/Microsoft.Compute/galleries/${galleryName}/images?api-version=2023-07-03`,
  { headers }
);

if (!definitionsRes.ok) {
  throw new Error(`Failed to list image definitions in gallery '${galleryName}': ${definitionsRes.status} ${definitionsRes.statusText}`);
}

const definitionsJson = await definitionsRes.json();
const allDefinitions = definitionsJson.value || [];

if (allDefinitions.length === 0) {
  throw new Error(`No image definitions found in gallery '${galleryName}'.`);
}

// Filter by OS type when specified
const definitions = osFilter
  ? allDefinitions.filter(def => (def.properties?.osType || "").toLowerCase() === osFilter.toLowerCase())
  : allDefinitions;

if (definitions.length === 0) {
  throw new Error(`No image definitions found for OS '${osFilter}' in gallery '${galleryName}'.`);
}

// Step 2: For each definition, fetch the latest published version
const versionResults = await Promise.all(
  definitions.map(async (def) => {
    const versionsRes = await fetch(
      `https://management.azure.com${def.id}/versions?api-version=2023-07-03&$orderby=name desc`,
      { headers }
    );

    if (!versionsRes.ok) {
      return null; // skip definitions with inaccessible versions
    }

    const versionsJson = await versionsRes.json();
    const versions = (versionsJson.value || []).filter(
      v => v.properties?.publishingProfile?.excludeFromLatest !== true
    );

    if (versions.length === 0) {
      return null;
    }

    // Sort descending by version name (semver: "major.minor.patch")
    versions.sort((a, b) => {
      const aParts = a.name.split('.').map(Number);
      const bParts = b.name.split('.').map(Number);
      for (let i = 0; i < 3; i++) {
        if ((bParts[i] || 0) !== (aParts[i] || 0)) return (bParts[i] || 0) - (aParts[i] || 0);
      }
      return 0;
    });

    const latestVersion = versions[0];
    const osType  = def.properties?.osType  || "Unknown";
    const osState = def.properties?.osState || "";

    return {
      value: latestVersion.id,
      label: `${def.name} (${osType}${osState ? " / " + osState : ""}) — v${latestVersion.name}`
    };
  })
);

const imageOptions = versionResults
  .filter(Boolean)
  .sort((a, b) => a.label.localeCompare(b.label));

if (imageOptions.length === 0) {
  throw new Error(`No published image versions found in gallery '${galleryName}'.`);
}

const enumValues = imageOptions.map(o => o.value);
const enumLabels = imageOptions.map(o => o.label);

// ── Patch schema ───────────────────────────────────────────────────────────────
let modifiedJsonSchema = sg_context?.jsonSchema;
modifiedJsonSchema.properties.source_image_id = {
  ...modifiedJsonSchema.properties.source_image_id,
  enum:      enumValues,
  enumNames: enumLabels
};

return {
  jsonSchema: modifiedJsonSchema,
  uiSchema:   sg_context?.uiSchema,
  formData:   sg_context?.formData
};
