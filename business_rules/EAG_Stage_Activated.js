/**
 * Business Rule: EAG Stage Activated
 * Table:  x_ext_appr_stage
 * When:   after update
 * Filter: u_status CHANGES TO active
 * sys_id: bacfb5c1c3a90b541c70bf0d05013172
 *
 * When an EAG stage becomes active, creates sysapproval_approver records
 * so approvers receive native ServiceNow inbox/email notifications.
 */
var mgr = new ExternalApprovalManager();
mgr.activateStage(current.sys_id.toString());
