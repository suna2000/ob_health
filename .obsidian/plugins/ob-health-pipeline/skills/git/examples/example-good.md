# Git 示例：提交规范

## 好的提交信息

```
feat: add user authentication endpoint

- POST /api/auth/login accepts email/password
- Returns JWT token with 24h expiry
- Input validation with Pydantic

fix: handle null user in profile

Profile page crashed when user had no role
assigned. Added null check for role.name.

refactor: extract password validation

Moved password_strength_check() from
auth_service.py to dedicated validator module.

test: add unit tests for parse_date

Added 5 test cases covering valid dates,
invalid formats, and edge cases.
```

## 差的提交信息

```
fix stuff
updated
wip
changed things
```

## 差的提交信息 2

```
fix: fixed the bug that was causing the issue with the thing
```

太模糊，无法理解修复了什么。
