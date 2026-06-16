# x_ext_appr — External Approval Gateway

ServiceNow scoped application that allows third-party systems to submit approval requests into ServiceNow, run multi-stage sequential/parallel approvals through the native inbox, and receive a callback when complete.

## Instance
`https://dev388586.service-now.com`

## Architecture

```
Third Party  →  POST /requests API  →  x_ext_appr_request
                                    →  x_ext_appr_stage (one per stage)
                                    →  x_ext_appr_approver (one per approver)

User clicks "Start Approval" on portal
  → Stage 1 status = active
  → BR: EAG Stage Activated fires
  → Creates sysapproval_approver records (native inbox/email)

Approver approves/rejects in ServiceNow inbox
  → BR: EAG Approval Decision fires
  → ExternalApprovalManager.advanceRequest() or .rejectStage()
  → Fires callback POST to third-party callback_url
```

## API Endpoints

Base URL: `https://dev388586.service-now.com/api/1359466/ext_approval_gateway`

| Method | Path | Description |
|--------|------|-------------|
| POST | `/requests` | Submit a new approval request |
| PUT | `/requests/{request_sys_id}/stages/{stage_order}/approvers` | Replace a pending approver |

## Tables

| Table | Label | Purpose |
|-------|-------|---------|
| `x_ext_appr_request` | External Approval Request | Master request record |
| `x_ext_appr_stage` | External Approval Stage | One record per approval stage |
| `x_ext_appr_approver` | External Approval Approver | One record per approver per stage |

## Portal

URL pattern: `https://dev388586.service-now.com/sp?id=ext_approval&request_id={sys_id}`

Shows request details, stage/approver statuses, Start Approval button (pending only), final result banner.

## Approval Flow

1. POST `/requests` → creates request (status: `pending`), stages, approvers
2. User opens portal URL, clicks **Start Approval Process**
3. Stage 1 becomes `active` → Business Rule creates `sysapproval_approver` records
4. Approvers receive native ServiceNow notifications, approve/reject via inbox
5. On all approve → next stage activates (repeat from 3) or request marked `approved`
6. On any reject → all remaining stages/approvers cancelled, request marked `rejected`
7. Callback POSTed to `callback_url` with result payload

## Rejection Behavior

If any approver rejects at any stage, the entire request is immediately rejected. All remaining stages and approvers are cancelled and the callback fires with `result: "rejected"`.

## Contents

```
tables/             Field definitions for all 3 tables
script_includes/    ExternalApprovalManager.js
business_rules/     EAG Stage Activated, EAG Approval Decision
rest_api/           Scripted REST API scripts (POST + PUT)
portal/             Service Portal widget HTML/CSS/JS/server script
deploy/             Deployment reference (sys_ids, curl examples)
```
