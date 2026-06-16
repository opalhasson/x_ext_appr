#!/bin/bash
# External Approval Gateway — API Usage Examples
INSTANCE="https://dev388586.service-now.com"
BASE="$INSTANCE/api/1359466/ext_approval_gateway"
AUTH="admin:YOUR_PASSWORD"

# Submit Approval Request (HTTP 201)
curl -s -u "$AUTH" -X POST -H "Content-Type: application/json" "$BASE/requests" \
  -d '{
    "item": {
      "title": "Budget Approval Q3",
      "source_system": "SAP",
      "external_id": "SAP-98765",
      "callback_url": "https://your-system.com/api/approval-result"
    },
    "stages": [
      {"order": 1, "type": "sequential", "label": "Direct Manager", "approvers": ["1000123"]},
      {"order": 2, "type": "parallel",   "label": "Finance & Legal", "approvers": ["1000456","1000789"]}
    ]
  }'

# Replace Approver (HTTP 200)
curl -s -u "$AUTH" -X PUT -H "Content-Type: application/json" \
  "$BASE/requests/{request_sys_id}/stages/1/approvers" \
  -d '{"current_approver": "1000123", "new_approver": "1000999"}'

# Portal URL
# https://dev388586.service-now.com/sp?id=ext_approval&request_id={request_sys_id}
