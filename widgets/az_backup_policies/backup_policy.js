// Azure Backup Policies Dropdown Custom Code Widget
// Fetches VM backup policies from the Recovery Services vault in the subscription

const triggerType = sg_context?.triggerInfo?.triggerType;

// Azure credentials
const subscriptionId = sg_context?.viewContext?.currentDeploymentPlatformConfig[0]?.config?.armSubscriptionId;
const accessToken = sg_context?.viewContext?.currentDeploymentPlatformConfig[0]?.config?.azureAccessToken;

if (!subscriptionId) {
  throw new Error("Missing Azure subscription ID. Please ensure ARM credentials are configured in deployment platform.");
}

if (!accessToken) {
  throw new Error("Missing Azure access token. Please ensure OIDC is configured in deployment platform.");
}

if (triggerType === "onSelection") {
  const valueSelected = sg_context?.triggerInfo?.valueSelected;
  let formData = sg_context?.formData || {};
  formData["backup_policy_name"] = valueSelected;

  return {
    jsonSchema: sg_context.jsonSchema,
    uiSchema: sg_context.uiSchema,
    formData
  };
}

// Region to country code mapping
const regionToCode = {
  "southeastasia": "sea",
  "westeurope": "weu",
  "northcentralus": "ncus",
  "brazilsouth": "bs",
  "northeurope": "neu",
  "southcentralus": "scus",
  "ukwest": "ukw",
  "uksouth": "uks",
  "centralindia": "ci",
  "westus3": "wus3",
  "eastus2": "eus2",
  "westus2": "wus2",
  "swedencentral": "swc",
  "eastus": "eus",
  "francecentral": "fc",
  "germanywestcentral": "gwc",
  "canadaeast": "cae",
  "centralus": "cus",
  "koreasouth": "ks",
  "westcentralus": "wcus",
  "canadacentral": "cac",
  "uaenorth": "uaen",
  "westus": "wus",
  "australiacentral": "auc",
  "australiacentral2": "auc2",
  "australiasoutheast": "ause",
  "westindia": "wi",
  "australiaeast": "aue",
  "koreacentral": "kc",
  "eastasia": "ea",
  "norwayeast": "noe",
  "southafricanorth": "san",
  "japanwest": "jw",
  "japaneast": "je",
  "southindia": "si",
  "switzerlandnorth": "swn",
  "uaecentral": "uaec",
  "francesouth": "fs",
  "germanynorth": "gn",
  "southafricawest": "saw",
  "norwaywest": "now",
  "switzerlandwest": "sww",
  "braziilsoutheast": "bse"
};

const headers = {
  Authorization: `Bearer ${accessToken}`,
  Accept: "application/json"
};

// Step 1: Fetch subscription details to get tags
const subRes = await fetch(`https://management.azure.com/subscriptions/${subscriptionId}?api-version=2022-12-01`, { headers });

if (!subRes.ok) {
  throw new Error(`Failed to fetch subscription details: ${subRes.status} ${subRes.statusText}`);
}

const subJson = await subRes.json();
const subscriptionTags = subJson.tags || {};

const stage = subscriptionTags["SCP-AZURE-Environment"];
if (!stage) {
  throw new Error("Subscription tag 'SCP-AZURE-Environment' not found.");
}

const primaryRegion = subscriptionTags["SCP-AZURE-Primary-Region"];
if (!primaryRegion) {
  throw new Error("Subscription tag 'SCP-AZURE-Primary-Region' not found.");
}

const countryCode = regionToCode[primaryRegion.toLowerCase()];
if (!countryCode) {
  throw new Error(`No country code mapping found for region '${primaryRegion}'.`);
}

const vaultName = `rsv-backup-${stage.toLowerCase()}-${countryCode}-001`;

// Step 2: Find the vault to determine its resource group
const vaultsRes = await fetch(`https://management.azure.com/subscriptions/${subscriptionId}/providers/Microsoft.RecoveryServices/vaults?api-version=2024-04-01`, { headers });

if (!vaultsRes.ok) {
  throw new Error(`Failed to list Recovery Services vaults: ${vaultsRes.status} ${vaultsRes.statusText}`);
}

const vaultsJson = await vaultsRes.json();
const matchingVault = (vaultsJson.value || []).find(v => v.name.toLowerCase() === vaultName.toLowerCase());

if (!matchingVault) {
  throw new Error(`Recovery Services vault '${vaultName}' not found in the subscription.`);
}

// Extract resource group from the vault's ID
const vaultIdParts = matchingVault.id.split('/');
const rgIndex = vaultIdParts.indexOf('resourceGroups');
const resourceGroupName = vaultIdParts[rgIndex + 1];

// Step 3: Fetch backup policies filtered for Azure IaaS VM
const policiesRes = await fetch(
  `https://management.azure.com/subscriptions/${subscriptionId}/resourceGroups/${resourceGroupName}/providers/Microsoft.RecoveryServices/vaults/${vaultName}/backupPolicies?api-version=2024-04-01&$filter=backupManagementType eq 'AzureIaasVM'`,
  { headers }
);

if (!policiesRes.ok) {
  throw new Error(`Failed to fetch backup policies: ${policiesRes.status} ${policiesRes.statusText}`);
}

const policiesJson = await policiesRes.json();
const policies = policiesJson.value || [];

if (policies.length === 0) {
  throw new Error(`No VM backup policies found in vault '${vaultName}'.`);
}

const policyNames = policies
  .map(p => p.name)
  .filter(name => name !== "DefaultPolicy" && name !== "EnhancedPolicy")
  .sort();

const enumValues = ["NOBACKUP", ...policyNames];
const enumLabels = ["NO BACKUP", ...policyNames];

let modifiedJsonSchema = sg_context?.jsonSchema;
modifiedJsonSchema.properties.backup.properties.backup_policy_name = {
  ...modifiedJsonSchema.properties.backup.properties.backup_policy_name,
  enum: enumValues,
  enumNames: enumLabels
};

return {
  jsonSchema: modifiedJsonSchema,
  uiSchema: sg_context?.uiSchema,
  formData: sg_context?.formData
};
