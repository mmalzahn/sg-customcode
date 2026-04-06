// Azure Subnet IDs Dropdown Custom Code Widget (Network Interface)
// Fetches all subnet IDs from all VNets for subnet_id inside network_interfaces.<element>

const triggerType = sg_context?.triggerInfo?.triggerType;

// Dynamic field name from trigger info (handles additionalProperties context)
const fieldName = sg_context?.triggerInfo?.fieldinfo?.name || "subnet_id";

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
  formData[fieldName] = valueSelected;

  return {
    jsonSchema: sg_context.jsonSchema,
    uiSchema: sg_context.uiSchema,
    formData
  };
}

// Default case - onLoadItems
// Fetch all VNets in the subscription (includes subnets in the response)
const res = await fetch(`https://management.azure.com/subscriptions/${subscriptionId}/providers/Microsoft.Network/virtualNetworks?api-version=2023-05-01`, {
  headers: {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json"
  }
});

if (!res.ok) {
  throw new Error(`Failed to fetch virtual networks: ${res.status} ${res.statusText}`);
}

const json = await res.json();

if (!json?.value || json.value.length === 0) {
  throw new Error("No virtual networks found in the subscription.");
}

// Extract all subnet IDs from all VNets
const subnetIds = json.value
  .flatMap(vnet => (vnet.properties?.subnets || []).map(subnet => subnet.id))
  .sort();

if (subnetIds.length === 0) {
  throw new Error("No subnets found in any virtual network in the subscription.");
}

// Create human-readable labels: "VNetName / SubnetName"
const subnetLabels = subnetIds.map(id => {
  const parts = id.split('/');
  const vnetName = parts[parts.indexOf('virtualNetworks') + 1];
  const subnetName = parts[parts.indexOf('subnets') + 1];
  return `${vnetName} / ${subnetName}`;
});

let modifiedJsonSchema = sg_context?.jsonSchema;

const subnetPatch = { enum: subnetIds, enumNames: subnetLabels };

// 1) networking.subnet_id (top-level subnet)
const networkingProps = modifiedJsonSchema.properties.networking?.properties;
if (networkingProps?.subnet_id) {
  networkingProps.subnet_id = { ...networkingProps.subnet_id, ...subnetPatch };
}

// 2) networking.network_interfaces.<element>.subnet_id (per NIC)
const nicAdditional = networkingProps?.network_interfaces?.additionalProperties?.properties;
if (nicAdditional?.subnet_id) {
  nicAdditional.subnet_id = { ...nicAdditional.subnet_id, ...subnetPatch };
}

// 3) networking.network_interfaces.<element>.additional_ip_configurations.<element>.subnet_id
const ipCfgAdditional = nicAdditional?.additional_ip_configurations?.additionalProperties?.properties;
if (ipCfgAdditional?.subnet_id) {
  ipCfgAdditional.subnet_id = { ...ipCfgAdditional.subnet_id, ...subnetPatch };
}

return {
  jsonSchema: modifiedJsonSchema,
  uiSchema: sg_context?.uiSchema
};
