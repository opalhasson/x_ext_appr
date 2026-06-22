# Todo Item Detail — Widget & Page

Service Portal widget and page that displays a **single To-Do item**, with all display configuration driven by the `sn_hr_sp_todos_config` table.

## Page URL

```
https://dev388586.service-now.com/sp?id=todo_item_detail
  &config_id=<sn_hr_sp_todos_config.sys_id>
  &item_id=<record.sys_id>
```

### Example (Approvals config)

```
https://dev388586.service-now.com/sp?id=todo_item_detail
  &config_id=23fb71a8731023002ceb31d7caf6a7b6
  &item_id=<sysapproval_approver.sys_id>
```

## Deployed sys_ids

| Artifact | ID | sys_id |
|---|---|---|
| Widget | `todo-item-detail` | `a7d8600fc3e1c7941c70bf0d050131c1` |
| Page   | `todo_item_detail`  | `54e8a00fc3e1c7941c70bf0d0501311b` |

## How `sn_hr_sp_todos_config` drives the display

| Config field | Effect |
|---|---|
| `title_type = custom` | Heading comes from `custom_title` |
| `title_type = field`  | Heading dot-walks `title_field` on the item record |
| `detail_fields`       | First two fields → blue linked record row (number - description). Fields 3+ → plain key-value rows |
| `link_to_task = true` | The linked record row is clickable and goes to the task ticket page |
| `tab`                 | `open` / `completed` / `rejected` — reflected in overdue / status display |

For **`sysapproval_approver`** records the widget also renders:
- "Do you want to approve the following: …?" question
- Comment textarea
- **Reject** / **Approve** buttons (posts the decision back to the approval record)

## Files

| File | Purpose |
|---|---|
| `widget_template.html` | AngularJS HTML template |
| `widget_server.js`     | Server-side GlideScript — loads config + item, builds data object |
| `widget_client.js`     | Client-side controller — handles Approve/Reject button actions |
| `widget_css.css`       | Scoped CSS |

## Redeploy

```bash
cd todo_item_page
python3 deploy.py
```

Source: `/Users/opalhasson/Desktop/Servicenow/todo_item_page/deploy.py`
