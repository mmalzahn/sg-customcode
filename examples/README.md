# CustomCodeWidget Examples

Reference implementations of StackGuardian noCode CustomCodeWidgets for common Azure integration patterns.

## Examples

### 1. Backup Policy Dropdown (`customCode_backup_policy_name.js`)

**Purpose**: Populate a dropdown with VM backup policies from Recovery Services vault.

**Trigger Types**: `onLoadItems`, `onSelection`

**Key Features**:
- Reads subscription tags (`SCP-AZURE-Environment`, `SCP-AZURE-Primary-Region`) to determine vault name
- Uses region-to-country-code mapping to construct standardized vault naming
- Multi-step Azure API workflow (subscription → vaults → policies)
- Filters policies and excludes default system policies
- Returns enum values (`NOBACKUP` + policy names) with human-readable enumNames

**Use Case**: VM backup configuration forms that need dynamic policy selection based on subscription context.

**API Calls**:
1. `GET /subscriptions/{id}` — fetch subscription tags
2. `GET /subscriptions/{id}/providers/Microsoft.RecoveryServices/vaults` — list vaults
3. `GET /subscriptions/{id}/resourceGroups/{rg}/providers/Microsoft.RecoveryServices/vaults/{name}/backupPolicies` — list policies

---

### 2. Subnet IDs Dropdown (`customCode_subnet_id.js`)

**Purpose**: Populate subnet ID dropdowns across multiple schema levels (top-level, network interfaces, additional IP configs).

**Trigger Types**: `onLoadItems`, `onSelection`

**Key Features**:
- Uses dynamic field name (`sg_context.triggerInfo.fieldinfo.name`) for nested/additionalProperties contexts
- Single API call to fetch all VNets and nested subnets
- Creates human-readable labels: `"VNetName / SubnetName"`
- Patches three schema locations simultaneously:
  - `networking.subnet_id` (top-level)
  - `networking.network_interfaces.<element>.subnet_id` (per NIC)
  - `networking.network_interfaces.<element>.additional_ip_configurations.<element>.subnet_id`

**Use Case**: VM networking configuration forms with multiple subnet selection points (primary, secondary IPs, additional NICs).

**API Call**:
- `GET /subscriptions/{id}/providers/Microsoft.Network/virtualNetworks` — fetch all VNets with nested subnets

---

## How to Use

1. **Copy to widget directory**: Move these files to `sgnocodejson/` in your template
2. **Customize**: Adapt field names, API endpoints, or tags as needed for your template
3. **Embed in ui.json**: Escape the `.js` code and embed into `apiSchema.handler` for the target field
4. **Test**: Use the Form Builder's Test Mode to validate widget behavior

## Common Patterns

### Pattern: Dynamic Field Name
```js
const fieldName = sg_context?.triggerInfo?.fieldinfo?.name || "default_field";
formData[fieldName] = valueSelected;
```
Handles widgets used in `additionalProperties` (dynamic object schemas).

### Pattern: Multi-Schema Patching
```js
modifiedJsonSchema.properties.field1 = { ...modifiedJsonSchema.properties.field1, enum: values };
modifiedJsonSchema.properties.nested.properties.field2 = { ...modifiedJsonSchema.properties.nested.properties.field2, enum: values };
```
Update enum values across nested schema locations.

### Pattern: Subscription Context
```js
const subscriptionTags = await fetch(`subscriptions/${subId}?api-version=...`);
const stage = subJson.tags["ENVIRONMENT_TAG"];
```
Use subscription tags to determine resource naming, vaults, or filtering.

---

## Testing Checklist

Before embedding into `ui.json`:
- [ ] Widget handles `onLoadItems` — dropdown populates correctly
- [ ] Widget handles `onSelection` — value stored in formData
- [ ] Azure credentials validated upfront
- [ ] All API calls check `res.ok`
- [ ] Empty results throw user-friendly errors
- [ ] `enum` and `enumNames` arrays equal length
- [ ] Return object contains required `jsonSchema` and `uiSchema`

---

## Related Documentation

- [CustomCodeWidget Guidelines](../../.copilot/instructions/customCodeWidget.instructions.md)
- [StackGuardian noCode Docs](https://docs.stackguardian.io/docs/develop/library/nocode_template_builder/#custom-code-widgets)
